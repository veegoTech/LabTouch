/**
 * LabTouch — Multi-Modal Answer Evaluator
 * - Deterministic checking for ALL objective, numeric, formula, and code-output questions (ZERO eval!)
 * - Structured rubric evaluation for short_answer / descriptive (supports optional live AI rubric
 *   with honest `needs_review` flag whenever grading evidence is uncertain).
 */

import { callStructuredAi, getActiveProviderInfo } from '../providers.js';
import { GEMINI_TIMEOUT_MS, stripMarkdownFences } from '../shared.js';
import { RUBRIC_EVAL_SCHEMA, RUBRIC_EVAL_SYSTEM, buildRubricPrompt } from './prompt.js';
import { type AssessmentQuestion, type QuestionEvaluation, type RubricEvaluationBreakdown } from './types.js';

function norm(v: unknown): string {
  return String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'`]+$/g, '')
    .replace(/\s+/g, ' ');
}

export type RubricAiCaller = (params: {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  timeoutMs: number;
}) => Promise<string>;

async function defaultRubricCaller(params: {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  timeoutMs: number;
}): Promise<string> {
  return callStructuredAi({
    systemInstruction: params.systemInstruction,
    inputBlocks: [{ type: 'text', text: params.prompt }],
    schema: params.schema,
    thinkingLevel: 'low',
    timeoutMs: params.timeoutMs,
  });
}

function makeFeedback(
  status: QuestionEvaluation['status'],
  score: number,
  maxMarks: number,
  question: AssessmentQuestion,
): { title: string; message: string } {
  if (status === 'correct') {
    return {
      title: 'Spot on!',
      message: `You earned ${score}/${maxMarks} marks. ${question.explanation}`,
    };
  }
  if (status === 'partial') {
    return {
      title: 'Good progress — partially correct',
      message: `You earned ${score}/${maxMarks} marks. Review the details below to strengthen the missing piece.`,
    };
  }
  if (status === 'needs_review') {
    return {
      title: 'Flagged for review',
      message: `Your response (${score}/${maxMarks} provisional) shows effort but needs teacher/rubric review for final credit.`,
    };
  }
  return {
    title: 'Let’s review this concept',
    message: `You earned ${score}/${maxMarks} marks. ${question.misconception_note || 'Try reading the hint and comparing with the core explanation.'}`,
  };
}

export async function evaluateQuestionAnswer(
  question: AssessmentQuestion,
  response: unknown,
  options: {
    language?: string;
    useAiRubric?: boolean;
    rubricAiCaller?: RubricAiCaller;
  } = {},
): Promise<QuestionEvaluation> {
  const maxMarks = question.max_marks || 2;
  const language = options.language || 'English';
  const details: string[] = [];

  let status: QuestionEvaluation['status'] = 'incorrect';
  let ratio = 0;
  let method: QuestionEvaluation['evaluation_method'] = 'deterministic';
  let needsReview = false;
  let rubricBreakdown: RubricEvaluationBreakdown | null = null;
  let customMessage: string | null = null;

  // Empty answer guard
  const isEmpty =
    response === null ||
    response === undefined ||
    (typeof response === 'string' && !response.trim()) ||
    (Array.isArray(response) && response.length === 0) ||
    (typeof response === 'object' && !Array.isArray(response) && Object.keys(response).length === 0);

  if (isEmpty) {
    return {
      question_id: question.question_id,
      question_type: question.question_type,
      objective_id: question.objective_id,
      concept_tag: question.concept_tag,
      difficulty: question.difficulty,
      status: 'incorrect',
      score: 0,
      max_marks: maxMarks,
      percentage: 0,
      feedback_title: 'Unanswered question',
      feedback_message: 'No answer was submitted for this question. Give it a try using the hint below!',
      hint: question.hint,
      explanation: question.explanation,
      evaluation_method: 'deterministic',
      needs_review: false,
      rubric_breakdown: null,
      allow_retry: true,
      details: ['Response was empty or missing.'],
    };
  }

  switch (question.question_type) {
    case 'mcq_single':
    case 'diagram_based':
    case 'scenario':
    case 'practical_application': {
      if (Array.isArray(question.options) && question.options.length > 0) {
        const picked = Number(response);
        if (Number.isInteger(picked) && picked === (question.correct_index ?? 0)) {
          ratio = 1;
          details.push(`Matched option "${question.options[picked]}".`);
        } else {
          ratio = 0;
          details.push(`Selected "${question.options[picked] ?? 'invalid option'}".`);
        }
        break;
      }
      // Fall through to rubric grading when options are absent
    }
    /* falls through */
    case 'short_answer':
    case 'descriptive': {
      const text = String(response).trim();
      const accepted = (question.accepted_answers || []).map(norm);
      if (accepted.length > 0 && accepted.includes(norm(text))) {
        ratio = 1;
        details.push('Matched accepted concept answer.');
        break;
      }

      // Optional live AI rubric evaluation
      const canUseAi = Boolean(options.useAiRubric) && (typeof options.rubricAiCaller === 'function' || getActiveProviderInfo().configured);
      if (canUseAi) {
        try {
          const caller = options.rubricAiCaller || defaultRubricCaller;
          const raw = await caller({
            systemInstruction: RUBRIC_EVAL_SYSTEM,
            prompt: buildRubricPrompt(question, text, language),
            schema: RUBRIC_EVAL_SCHEMA,
            timeoutMs: GEMINI_TIMEOUT_MS,
          });
          const parsed = JSON.parse(stripMarkdownFences(raw)) as {
            score_ratio?: number;
            conceptual_accuracy?: number;
            completeness?: number;
            relevance?: number;
            explanation_quality?: number;
            missing_points?: string[];
            feedback_message?: string;
            needs_review?: boolean;
          };
          ratio = Math.max(0, Math.min(1, Number(parsed.score_ratio ?? 0)));
          needsReview = Boolean(parsed.needs_review);
          method = 'rubric_ai';
          customMessage = typeof parsed.feedback_message === 'string' ? parsed.feedback_message : null;
          rubricBreakdown = {
            conceptual_accuracy: Math.max(0, Math.min(100, Number(parsed.conceptual_accuracy ?? Math.round(ratio * 100)))),
            completeness: Math.max(0, Math.min(100, Number(parsed.completeness ?? Math.round(ratio * 100)))),
            relevance: Math.max(0, Math.min(100, Number(parsed.relevance ?? Math.round(ratio * 100)))),
            explanation_quality: Math.max(0, Math.min(100, Number(parsed.explanation_quality ?? Math.round(ratio * 100)))),
            missing_points: Array.isArray(parsed.missing_points) ? parsed.missing_points.map(String).slice(0, 5) : [],
          };
          details.push(`AI rubric conceptual accuracy: ${rubricBreakdown.conceptual_accuracy}%, completeness: ${rubricBreakdown.completeness}%.`);
          break;
        } catch {
          // Gracefully degrade to deterministic rubric heuristic
          needsReview = true;
          details.push('AI rubric unavailable — graded with keyword rubric and flagged for review.');
        }
      }

      // Deterministic rubric heuristic (never assumes one exact sentence!)
      method = 'rubric_heuristic';
      const normAns = norm(text);
      const criteria = question.rubric_criteria || [];
      if (criteria.length > 0) {
        let earnedW = 0;
        let totalW = 0;
        const missing: string[] = [];
        for (const c of criteria) {
          totalW += c.weight || 1;
          const hit = c.keywords.some((kw) => normAns.includes(norm(kw)));
          if (hit) {
            earnedW += c.weight || 1;
            details.push(`✓ Covered: ${c.criterion}`);
          } else {
            missing.push(c.criterion);
            details.push(`✗ Missing: ${c.criterion}`);
          }
        }
        ratio = totalW > 0 ? earnedW / totalW : 0;
        rubricBreakdown = {
          conceptual_accuracy: Math.round(ratio * 100),
          completeness: Math.round(ratio * 100),
          relevance: normAns.length >= 12 ? 80 : 40,
          explanation_quality: normAns.split(' ').length >= 8 ? 80 : 50,
          missing_points: missing,
        };
        if (ratio > 0 && ratio < 0.99 && text.split(/\s+/).length >= 10) {
          needsReview = true;
        }
      } else {
        // Only reference points exist — honestly flag for review
        needsReview = true;
        ratio = text.split(/\s+/).length >= 6 ? 0.5 : 0;
        details.push('Open-ended answer logged for teacher review.');
      }
      break;
    }

    case 'mcq_multi': {
      const picked = Array.isArray(response)
        ? [...new Set(response.map((x) => Number(x)).filter((n) => Number.isInteger(n)))]
        : [];
      const correct = new Set(question.correct_indices || []);
      let hits = 0;
      let wrong = 0;
      for (const p of picked) {
        if (correct.has(p)) hits++;
        else wrong++;
      }
      ratio = correct.size > 0 ? Math.max(0, (hits - wrong * 0.5) / correct.size) : 0;
      details.push(`${hits}/${correct.size} correct option(s) picked${wrong ? `, ${wrong} incorrect` : ''}.`);
      break;
    }

    case 'true_false': {
      const userBool =
        typeof response === 'boolean'
          ? response
          : String(response).trim().toLowerCase() === 'true';
      ratio = userBool === Boolean(question.correct_boolean) ? 1 : 0;
      details.push(`You chose ${userBool ? 'True' : 'False'}.`);
      break;
    }

    case 'fill_blank': {
      const blanks = question.blanks || [];
      const rObj = response && typeof response === 'object' && !Array.isArray(response) ? (response as Record<string, unknown>) : {};
      let ok = 0;
      for (const b of blanks) {
        const u = norm(rObj[b.id]);
        const uNum = Number(String(rObj[b.id] ?? '').trim());
        const matched = b.accepted_answers.some((acc) => {
          if (u === norm(acc)) return true;
          const aNum = Number(acc);
          return b.numeric_tolerance !== null && b.numeric_tolerance !== undefined && Number.isFinite(uNum) && Number.isFinite(aNum) && Math.abs(uNum - aNum) <= b.numeric_tolerance;
        });
        if (matched) ok++;
        details.push(`${b.id}: ${matched ? 'Correct' : 'Needs review'}`);
      }
      ratio = blanks.length ? ok / blanks.length : 0;
      break;
    }

    case 'matching': {
      const pairs = question.pairs || [];
      const rObj = response && typeof response === 'object' && !Array.isArray(response) ? (response as Record<string, unknown>) : {};
      let ok = 0;
      for (const p of pairs) {
        const hit = norm(rObj[p.id]) === norm(p.right);
        if (hit) ok++;
        details.push(`${hit ? '✓' : '✗'} ${p.left}`);
      }
      ratio = pairs.length ? ok / pairs.length : 0;
      break;
    }

    case 'ordering': {
      const exp = question.correct_order || [];
      const got = Array.isArray(response) ? response.map(String) : [];
      let ok = 0;
      for (let i = 0; i < exp.length; i++) {
        if (norm(got[i]) === norm(exp[i])) ok++;
      }
      ratio = exp.length ? ok / exp.length : 0;
      details.push(`${ok}/${exp.length} items placed accurately.`);
      break;
    }

    case 'problem_solving':
    case 'code_based': {
      if (typeof question.expected_numeric === 'number' && Number.isFinite(question.expected_numeric)) {
        method = question.verification_formula ? 'formula_verified' : 'deterministic';
        const num = Number(String(response).trim());
        const tol = question.numeric_tolerance ?? 0.05;
        if (Number.isFinite(num) && Math.abs(num - question.expected_numeric) <= tol) {
          ratio = 1;
          details.push(`Answer ${num} matches verified target ${question.expected_numeric} (±${tol}).`);
        } else {
          ratio = 0;
          details.push(`Received ${String(response).trim()}; check formula substitution and signs.`);
        }
      } else if (question.expected_output) {
        ratio = norm(response) === norm(question.expected_output) ? 1 : 0;
        details.push(ratio === 1 ? 'Program output matches test case!' : `Expected output differs from "${String(response).trim()}".`);
      } else if (Array.isArray(question.options) && question.options.length > 0 && Number.isInteger(Number(response))) {
        ratio = Number(response) === (question.correct_index ?? 0) ? 1 : 0;
      } else if (question.accepted_answers?.length) {
        ratio = question.accepted_answers.some((a) => norm(a) === norm(response)) ? 1 : 0;
      }
      break;
    }
  }

  status = needsReview && ratio > 0 && ratio < 0.99 ? 'needs_review' : ratio >= 0.99 ? 'correct' : ratio >= 0.34 ? 'partial' : 'incorrect';
  const score = Math.round(ratio * maxMarks * 10) / 10;
  const fb = makeFeedback(status, score, maxMarks, question);

  return {
    question_id: question.question_id,
    question_type: question.question_type,
    objective_id: question.objective_id,
    concept_tag: question.concept_tag,
    difficulty: question.difficulty,
    status,
    score,
    max_marks: maxMarks,
    percentage: Math.round(ratio * 100),
    feedback_title: fb.title,
    feedback_message: customMessage || fb.message,
    hint: status === 'correct' ? null : question.hint,
    explanation: question.explanation,
    evaluation_method: method,
    needs_review: needsReview,
    rubric_breakdown: rubricBreakdown,
    allow_retry: status !== 'correct',
    details,
  };
}
