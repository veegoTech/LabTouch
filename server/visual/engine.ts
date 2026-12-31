/**
 * LabTouch — Universal Diagram & Educational Visual Engine Orchestrator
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
import { VISUAL_PLAN_SCHEMA, VISUAL_SYSTEM_INSTRUCTION, buildVisualPrompt } from './prompt.js';
import {
  type GenerateVisualRequest,
  type VisualGenerationResult,
  type VisualType,
} from './types.js';
import {
  VALID_VISUAL_TYPES,
  buildVisualOfflineFallback,
  validateVisualResult,
} from './validator.js';

export type VisualAiCaller = (params: {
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
): StudentLevel {
  const parse = (v: unknown): StudentLevel | null => {
    if (typeof v !== 'string') return null;
    const l = v.trim().toLowerCase();
    if (l === 'beginner' || l === 'intermediate' || l === 'advanced') return l;
    return null;
  };
  return (
    parse(explicit) ||
    parse(teachingPlan?.student_level) ||
    parse(concept?.learning_requirements?.recommended_level) ||
    parse(concept?.identification?.difficulty) ||
    'beginner'
  );
}

export interface GenerateVisualOptions {
  aiCaller?: VisualAiCaller;
  maxRetries?: number;
  forceOfflineFallback?: boolean;
}

export async function generateVisual(
  body: GenerateVisualRequest,
  options: GenerateVisualOptions = {},
): Promise<VisualGenerationResult> {
  const concept =
    body.concept && typeof body.concept === 'object' && !Array.isArray(body.concept)
      ? (body.concept as Partial<ConceptAnalysisResult>)
      : undefined;
  const teachingPlan =
    body.teachingPlan && typeof body.teachingPlan === 'object' && !Array.isArray(body.teachingPlan)
      ? (body.teachingPlan as Partial<TeachingSelectionResult>)
      : undefined;
  const explanation =
    body.explanation && typeof body.explanation === 'object' && !Array.isArray(body.explanation)
      ? (body.explanation as Partial<ExplanationResult>)
      : undefined;

  const rawTopic = typeof body.topicText === 'string' ? body.topicText.trim() : '';
  if (rawTopic.length > MAX_TEXT_CHARS) {
    throw createHttpError(
      400,
      `Text is too long. Please keep it under ${MAX_TEXT_CHARS.toLocaleString()} characters.`,
      'TEXT_TOO_LONG',
    );
  }

  let explicitVisualType: VisualType | null = null;
  if (typeof body.visualType === 'string' && body.visualType.trim() && body.visualType !== 'auto') {
    const candidate = body.visualType.trim().toLowerCase() as VisualType;
    if (!VALID_VISUAL_TYPES.has(candidate)) {
      throw createHttpError(
        400,
        `Unsupported visualType "${body.visualType}". Allowed: ${[...VALID_VISUAL_TYPES].join(', ')}.`,
        'INVALID_VISUAL_TYPE',
      );
    }
    explicitVisualType = candidate;
  }

  const inferredTopic =
    rawTopic ||
    concept?.identification?.topic ||
    explanation?.topic ||
    teachingPlan?.topic ||
    '';

  if (!inferredTopic) {
    throw createHttpError(
      400,
      'Please provide a topicText or structured concept/explanation data to visualize.',
      'EMPTY_INPUT',
    );
  }

  const studentLevel = resolveLevel(body.studentLevel, teachingPlan, concept);
  const outputLanguage =
    typeof body.outputLanguage === 'string' && body.outputLanguage.trim()
      ? body.outputLanguage.trim().slice(0, 40)
      : explanation?.language || concept?.input?.language || 'English';
  const allowOfflineFallback = Boolean(body.allowOfflineFallback || options.forceOfflineFallback);

  const hasInjectedCaller = typeof options.aiCaller === 'function';
  const activeProvider = getActiveProviderInfo();

  if (!hasInjectedCaller && (options.forceOfflineFallback || !activeProvider.configured)) {
    if (allowOfflineFallback) {
      return buildVisualOfflineFallback({
        topicText: inferredTopic,
        explicitVisualType,
        concept,
        teachingPlan,
        explanation,
        studentLevel,
        language: outputLanguage,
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
    const promptText = buildVisualPrompt({
      topicText: rawTopic || inferredTopic,
      explicitVisualType,
      concept,
      teachingPlan,
      explanation,
      studentLevel,
      outputLanguage,
      recoveryFeedback: recoveryFeedback.length > 0 ? recoveryFeedback : undefined,
    });

    const rawText = await caller({
      systemInstruction: VISUAL_SYSTEM_INSTRUCTION,
      inputBlocks: [{ type: 'text', text: promptText }],
      schema: VISUAL_PLAN_SCHEMA,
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

    const outcome = validateVisualResult(parsed, {
      topicFallback: inferredTopic.slice(0, 120),
      subjectFallback: concept?.identification?.subject || explanation?.subject || null,
      language: outputLanguage,
      studentLevel,
    });

    if (outcome.ok && outcome.result) {
      return outcome.result;
    }

    lastIssues = outcome.issues;
    recoveryFeedback = outcome.issues;
  }

  throw createHttpError(
    502,
    `The visual engine could not produce a valid specification after retrying (${lastIssues.join('; ')}).`,
    'INVALID_AI_RESPONSE',
  );
}
