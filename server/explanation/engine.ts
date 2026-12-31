/**
 * LabTouch — Universal Explanation Engine
 * Consumes ConceptAnalysisResult (Prompt 2), TeachingSelectionResult (Prompt 3),
 * student level, language, and optional question to produce structured explanations.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { callStructuredAi, getActiveProviderInfo } from '../providers.js';
import {
  GEMINI_TIMEOUT_MS,
  MAX_TEXT_CHARS,
  createHttpError,
  stripMarkdownFences,
  type MultimodalInputBlock,
} from '../shared.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import {
  EXPLANATION_SCHEMA,
  EXPLANATION_SYSTEM_INSTRUCTION,
  buildExplanationPrompt,
} from './prompt.js';
import { type ExplanationResult, type GenerateExplanationRequest } from './types.js';
import { buildExplanationOfflineFallback, validateExplanation } from './validator.js';

export type ExplanationAiCaller = (params: {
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
  teachingPlan?: Partial<TeachingSelectionResult>,
  concept?: Partial<ConceptAnalysisResult>,
): { level: StudentLevel; source: 'explicit' | 'concept_recommendation' | 'default_fallback' } {
  const parse = (v: unknown): StudentLevel | null => {
    if (typeof v !== 'string') return null;
    const l = v.trim().toLowerCase();
    if (l === 'beginner' || l === 'intermediate' || l === 'advanced') return l;
    return null;
  };
  const fromReq = parse(explicit);
  if (fromReq) return { level: fromReq, source: 'explicit' };

  const fromPlan = parse(teachingPlan?.student_level);
  if (fromPlan) return { level: fromPlan, source: 'concept_recommendation' };

  const fromConcept =
    parse(concept?.learning_requirements?.recommended_level) ||
    parse(concept?.identification?.difficulty);
  if (fromConcept) return { level: fromConcept, source: 'concept_recommendation' };

  return { level: 'beginner', source: 'default_fallback' };
}

export interface GenerateExplanationOptions {
  aiCaller?: ExplanationAiCaller;
  maxRetries?: number;
  forceOfflineFallback?: boolean;
}

export async function generateExplanation(
  body: GenerateExplanationRequest,
  options: GenerateExplanationOptions = {},
): Promise<ExplanationResult> {
  const concept =
    body.concept && typeof body.concept === 'object' && !Array.isArray(body.concept)
      ? (body.concept as Partial<ConceptAnalysisResult>)
      : undefined;
  const teachingPlan =
    body.teachingPlan && typeof body.teachingPlan === 'object' && !Array.isArray(body.teachingPlan)
      ? (body.teachingPlan as Partial<TeachingSelectionResult>)
      : undefined;
  const rawTopicText = typeof body.topicText === 'string' ? body.topicText.trim() : '';
  const studentQuestion =
    typeof body.studentQuestion === 'string' && body.studentQuestion.trim()
      ? body.studentQuestion.trim().slice(0, 1_000)
      : null;
  const outputLanguage =
    typeof body.outputLanguage === 'string' && body.outputLanguage.trim()
      ? body.outputLanguage.trim().slice(0, 40)
      : concept?.input?.language || 'English';
  const allowOfflineFallback = Boolean(body.allowOfflineFallback || options.forceOfflineFallback);

  if (rawTopicText.length > MAX_TEXT_CHARS) {
    throw createHttpError(
      400,
      `Text is too long. Please keep it under ${MAX_TEXT_CHARS.toLocaleString()} characters.`,
      'TEXT_TOO_LONG',
    );
  }

  const inferredTopic =
    rawTopicText ||
    concept?.identification?.topic ||
    concept?.concept_analysis?.core_idea ||
    concept?.input?.original_content ||
    teachingPlan?.topic ||
    '';

  if (!inferredTopic) {
    throw createHttpError(
      400,
      'Please provide a topicText or a structured concept object to explain.',
      'EMPTY_INPUT',
    );
  }

  const { level: studentLevel, source: levelSource } = resolveLevel(
    body.studentLevel,
    teachingPlan,
    concept,
  );

  const hasInjectedCaller = typeof options.aiCaller === 'function';
  const activeProvider = getActiveProviderInfo();

  if (!hasInjectedCaller && (options.forceOfflineFallback || !activeProvider.configured)) {
    if (allowOfflineFallback) {
      return buildExplanationOfflineFallback({
        topicText: inferredTopic,
        concept,
        teachingPlan,
        studentLevel,
        levelSource,
        language: outputLanguage,
        studentQuestion,
      });
    }
    throw createHttpError(
      503,
      'No AI provider is configured. Set up Groq, OpenRouter, Ollama, or Gemini in .env.local — or pass allowOfflineFallback: true.',
      'AI_NOT_CONFIGURED',
    );
  }

  const caller = options.aiCaller || defaultAiCaller;
  const maxRetries = typeof options.maxRetries === 'number' ? Math.max(0, options.maxRetries) : 1;

  let recoveryFeedback: string[] = [];
  let lastIssues: string[] = [];

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const promptText = buildExplanationPrompt({
      topicText: rawTopicText || inferredTopic,
      concept,
      teachingPlan,
      studentLevel,
      outputLanguage,
      studentQuestion: studentQuestion || undefined,
      recoveryFeedback: recoveryFeedback.length > 0 ? recoveryFeedback : undefined,
    });

    const rawText = await caller({
      systemInstruction: EXPLANATION_SYSTEM_INSTRUCTION,
      inputBlocks: [{ type: 'text', text: promptText }],
      schema: EXPLANATION_SCHEMA,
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
      lastIssues = ['Response was not valid JSON. Return ONLY valid JSON matching the schema.'];
      recoveryFeedback = lastIssues;
      continue;
    }

    const outcome = validateExplanation(parsed, {
      topicFallback: inferredTopic.slice(0, 120),
      subjectFallback: concept?.identification?.subject || teachingPlan?.subject || null,
      language: outputLanguage,
      studentLevel,
      levelSource,
      studentQuestion,
    });

    if (outcome.ok && outcome.result) {
      return outcome.result;
    }

    lastIssues = outcome.issues;
    recoveryFeedback = outcome.issues;
  }

  throw createHttpError(
    502,
    `The explanation engine could not produce valid structured content after retrying (${lastIssues.join('; ')}).`,
    'INVALID_AI_RESPONSE',
  );
}
