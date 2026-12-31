/**
 * LabTouch — AI Assessment & Personalised Learning Engine Orchestrator
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { callStructuredAi, getActiveProviderInfo } from '../providers.js';
import {
  GEMINI_TIMEOUT_MS,
  MAX_TEXT_CHARS,
  createHttpError,
  stripMarkdownFences,
  type MultimodalInputBlock,
} from '../shared.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { evaluateQuestionAnswer, type RubricAiCaller } from './evaluator.js';
import {
  analyzePerformance,
  buildProfileRecommendations,
  buildRecommendationsForGaps,
  computeMultiSignalDifficulty,
} from './personalizer.js';
import { ASSESSMENT_SCHEMA, ASSESSMENT_SYSTEM_INSTRUCTION, buildAssessmentPrompt } from './prompt.js';
import { getOrCreateProfile, saveAttemptToProfile } from './store.js';
import {
  type AssessmentMode,
  type AssessmentQuestionType,
  type AssessmentResult,
  type EvaluateAnswerRequest,
  type GenerateAssessmentRequest,
  type LearningRecommendation,
  type QuestionEvaluation,
  type StudentLearningProfile,
  type SubmitAssessmentRequest,
  type SubmissionAttemptRecord,
} from './types.js';
import {
  VALID_ASSESSMENT_MODES,
  VALID_QUESTION_TYPES,
  buildAssessmentOfflineFallback,
  validateAssessmentResult,
} from './validator.js';

export type AssessmentAiCaller = (params: {
  systemInstruction: string;
  inputBlocks: MultimodalInputBlock[];
  schema: Record<string, unknown>;
  timeoutMs: number;
}) => Promise<string>;

async function defaultAiCaller(params: {
  systemInstruction: string;
  inputBlocks: MultimodalInputBlock[];
  schema: Record<string, unknown>;
  timeoutMs: number;
}): Promise<string> {
  return callStructuredAi({
    systemInstruction: params.systemInstruction,
    inputBlocks: params.inputBlocks,
    schema: params.schema,
    thinkingLevel: 'medium',
    timeoutMs: params.timeoutMs,
  });
}

function resolveLevel(
  explicit: unknown,
  profileDiff: StudentLevel,
  teachingPlan?: Partial<TeachingSelectionResult>,
  concept?: Partial<ConceptAnalysisResult>,
): StudentLevel {
  const parse = (v: unknown): StudentLevel | null => {
    if (typeof v !== 'string') return null;
    const l = v.trim().toLowerCase();
    if (l === 'beginner' || l === 'intermediate' || l === 'advanced') return l;
    return null;
  };
  return (
    parse(explicit) ||
    profileDiff ||
    parse(teachingPlan?.student_level) ||
    parse(concept?.learning_requirements?.recommended_level) ||
    'beginner'
  );
}

export async function generateAssessment(
  body: GenerateAssessmentRequest,
  options: { aiCaller?: AssessmentAiCaller; maxRetries?: number; forceOfflineFallback?: boolean } = {},
): Promise<AssessmentResult> {
  const concept = body.concept && typeof body.concept === 'object' ? (body.concept as Partial<ConceptAnalysisResult>) : undefined;
  const teachingPlan = body.teachingPlan && typeof body.teachingPlan === 'object' ? (body.teachingPlan as Partial<TeachingSelectionResult>) : undefined;
  const explanation = body.explanation && typeof body.explanation === 'object' ? (body.explanation as Partial<ExplanationResult>) : undefined;

  const rawTopic = typeof body.topicText === 'string' ? body.topicText.trim() : '';
  if (rawTopic.length > MAX_TEXT_CHARS) {
    throw createHttpError(400, `Text is too long (max ${MAX_TEXT_CHARS.toLocaleString()} chars).`, 'TEXT_TOO_LONG');
  }

  const inferredTopic = rawTopic || concept?.identification?.topic || explanation?.topic || teachingPlan?.topic || '';
  if (!inferredTopic) {
    throw createHttpError(400, 'Please provide a topicText or lesson context to generate an assessment.', 'EMPTY_INPUT');
  }

  const modeRaw = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : 'practice';
  const mode: AssessmentMode = VALID_ASSESSMENT_MODES.has(modeRaw as AssessmentMode) ? (modeRaw as AssessmentMode) : 'practice';

  const profile = getOrCreateProfile(body.studentId);
  const studentLevel = resolveLevel(body.studentLevel, profile.current_difficulty, teachingPlan, concept);
  const outputLanguage =
    typeof body.outputLanguage === 'string' && body.outputLanguage.trim()
      ? body.outputLanguage.trim().slice(0, 40)
      : explanation?.language || 'English';

  const countRaw = typeof body.questionCount === 'number' && Number.isInteger(body.questionCount) ? body.questionCount : 5;
  const questionCount = Math.max(2, Math.min(10, countRaw));

  const timeLimitSeconds =
    typeof body.timeLimitSeconds === 'number' && Number.isFinite(body.timeLimitSeconds) && body.timeLimitSeconds >= 30
      ? Math.round(body.timeLimitSeconds)
      : mode === 'test'
        ? questionCount * 90
        : null;

  let requestedTypes: AssessmentQuestionType[] | undefined;
  if (Array.isArray(body.questionTypes) && body.questionTypes.length) {
    const out: AssessmentQuestionType[] = [];
    for (const t of body.questionTypes) {
      if (typeof t !== 'string') continue;
      const normType = t.trim().toLowerCase() as AssessmentQuestionType;
      if (!VALID_QUESTION_TYPES.has(normType)) {
        throw createHttpError(400, `Unsupported question type "${t}".`, 'INVALID_QUESTION_TYPE');
      }
      out.push(normType);
    }
    if (out.length) requestedTypes = out;
  }

  const weakConcepts = Array.isArray(body.weakConcepts)
    ? body.weakConcepts.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : mode === 'revision' || mode === 'adaptive'
      ? profile.weak_concepts.slice(0, 5)
      : [];

  const allowOfflineFallback = Boolean(body.allowOfflineFallback || options.forceOfflineFallback);
  const hasInjected = typeof options.aiCaller === 'function';
  if (!hasInjected && (options.forceOfflineFallback || !getActiveProviderInfo().configured)) {
    if (allowOfflineFallback) {
      return buildAssessmentOfflineFallback({
        topicText: inferredTopic,
        studentLevel,
        language: outputLanguage,
        mode,
        timeLimitSeconds,
      });
    }
    throw createHttpError(
      503,
      'No AI provider is configured. Configure Groq, OpenRouter, Ollama, or Gemini in .env.local — or pass allowOfflineFallback: true.',
      'AI_NOT_CONFIGURED',
    );
  }

  const caller = options.aiCaller || defaultAiCaller;
  const maxRetries = typeof options.maxRetries === 'number' ? Math.max(0, options.maxRetries) : 1;
  let recoveryFeedback: string[] = [];
  let lastIssues: string[] = [];

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const promptText = buildAssessmentPrompt({
      topicText: rawTopic || inferredTopic,
      mode,
      studentLevel,
      outputLanguage,
      questionCount,
      requestedTypes,
      weakConcepts,
      concept,
      teachingPlan,
      explanation,
      recoveryFeedback: recoveryFeedback.length ? recoveryFeedback : undefined,
    });

    const rawText = await caller({
      systemInstruction: ASSESSMENT_SYSTEM_INSTRUCTION,
      inputBlocks: [{ type: 'text', text: promptText }],
      schema: ASSESSMENT_SCHEMA,
      timeoutMs: GEMINI_TIMEOUT_MS,
    });

    if (!rawText || !rawText.trim()) {
      lastIssues = ['AI returned an empty response.'];
      recoveryFeedback = lastIssues;
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stripMarkdownFences(rawText));
    } catch {
      lastIssues = ['Response was not valid JSON.'];
      recoveryFeedback = lastIssues;
      continue;
    }

    const outcome = validateAssessmentResult(parsed, {
      topicFallback: inferredTopic.slice(0, 120),
      subjectFallback: concept?.identification?.subject || explanation?.subject || null,
      language: outputLanguage,
      studentLevel,
      mode,
      timeLimitSeconds,
    });

    if (outcome.ok && outcome.result) {
      return outcome.result;
    }
    lastIssues = outcome.issues;
    recoveryFeedback = outcome.issues;
  }

  throw createHttpError(
    502,
    `Assessment generator could not produce a valid assessment after retrying (${lastIssues.join('; ')}).`,
    'INVALID_AI_RESPONSE',
  );
}

export async function evaluateSingleAnswer(
  body: EvaluateAnswerRequest,
  options: { rubricAiCaller?: RubricAiCaller } = {},
): Promise<QuestionEvaluation> {
  if (!body || !body.question || typeof body.question !== 'object') {
    throw createHttpError(400, 'Please provide a valid "question" object to evaluate.', 'INVALID_QUESTION');
  }
  return evaluateQuestionAnswer(body.question, body.response, {
    language: typeof body.language === 'string' ? body.language : 'English',
    useAiRubric: Boolean(body.useAiRubric),
    rubricAiCaller: options.rubricAiCaller,
  });
}

export async function submitFullAssessment(
  body: SubmitAssessmentRequest,
  options: { rubricAiCaller?: RubricAiCaller } = {},
): Promise<{ attempt: SubmissionAttemptRecord; profile: StudentLearningProfile }> {
  if (!body || !body.assessment || typeof body.assessment !== 'object' || !Array.isArray(body.assessment.questions)) {
    throw createHttpError(400, 'Please provide a valid "assessment" object.', 'INVALID_ASSESSMENT');
  }
  const answers = body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers) ? body.answers : {};
  const assessment = body.assessment;

  const qResults: QuestionEvaluation[] = [];
  for (const q of assessment.questions) {
    const ev = await evaluateQuestionAnswer(q, answers[q.question_id], {
      language: assessment.language,
      useAiRubric: Boolean(body.useAiRubric),
      rubricAiCaller: options.rubricAiCaller,
    });
    qResults.push(ev);
  }

  const totalScore = Math.round(qResults.reduce((s, r) => s + r.score, 0) * 10) / 10;
  const maxScore = qResults.reduce((s, r) => s + r.max_marks, 0);
  const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;

  const timeTaken =
    typeof body.timeTakenSeconds === 'number' && Number.isFinite(body.timeTakenSeconds) && body.timeTakenSeconds >= 0
      ? Math.round(body.timeTakenSeconds)
      : 0;
  const hintsUsed =
    typeof body.hintsUsed === 'number' && Number.isFinite(body.hintsUsed) && body.hintsUsed >= 0
      ? Math.round(body.hintsUsed)
      : 0;

  const { conceptPerformance, difficultyPerformance, masteredObjectives, learningGaps } =
    analyzePerformance(assessment, qResults);

  const existingProfile = getOrCreateProfile(body.studentId);
  const adaptive = computeMultiSignalDifficulty(existingProfile, percentage, hintsUsed);
  const recommendations = buildRecommendationsForGaps(
    assessment.topic,
    conceptPerformance.filter((c) => c.status !== 'mastered'),
    adaptive.recommended,
    percentage,
  );

  const attempt: SubmissionAttemptRecord = {
    attempt_id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    assessment_id: assessment.assessment_id,
    topic: assessment.topic,
    subject: assessment.subject,
    mode: assessment.mode,
    language: assessment.language,
    submitted_at: new Date().toISOString(),
    time_taken_seconds: timeTaken,
    hints_used: hintsUsed,
    total_score: totalScore,
    max_score: maxScore,
    percentage,
    correct_count: qResults.filter((r) => r.status === 'correct').length,
    partial_count: qResults.filter((r) => r.status === 'partial').length,
    incorrect_count: qResults.filter((r) => r.status === 'incorrect').length,
    needs_review_count: qResults.filter((r) => r.status === 'needs_review').length,
    question_results: qResults,
    concept_performance: conceptPerformance,
    difficulty_performance: difficultyPerformance,
    mastered_objectives: masteredObjectives,
    learning_gaps: learningGaps,
    recommendations,
    adaptive_difficulty: adaptive,
  };

  const updatedProfile = saveAttemptToProfile(body.studentId, attempt);
  return { attempt, profile: updatedProfile };
}

export function getStudentHistory(studentId: unknown): SubmissionAttemptRecord[] {
  return getOrCreateProfile(studentId).history.slice().reverse();
}

export function getStudentProfile(studentId: unknown): StudentLearningProfile {
  return getOrCreateProfile(studentId);
}

export function getStudentProgress(studentId: unknown) {
  const p = getOrCreateProfile(studentId);
  return {
    student_id: p.student_id,
    insufficient_data: p.total_attempts === 0,
    overall_accuracy_pct: p.overall_accuracy_pct,
    current_difficulty: p.current_difficulty,
    total_attempts: p.total_attempts,
    topics_studied_count: p.topics_studied.length,
    topics_completed_count: p.topics_completed.length,
    topics_mastered_count: p.topics_mastered.length,
    topic_records: Object.values(p.topic_records),
    strong_concepts: p.objectives_mastered,
    weak_concepts: p.weak_concepts,
    current_streak: p.current_streak,
    best_streak: p.best_streak,
    accuracy_trend: p.accuracy_trend,
    recent_history: p.history.slice(-8).reverse(),
  };
}

export function getStudentRecommendations(studentId: unknown): LearningRecommendation[] {
  return buildProfileRecommendations(getOrCreateProfile(studentId));
}
