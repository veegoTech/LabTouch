/**
 * LabTouch — Universal Interactive Learning Activity Engine Orchestrator
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { callStructuredAi, getActiveProviderInfo } from '../providers.js';
import { type LearningSequenceResult } from '../sequence/types.js';
import {
  GEMINI_TIMEOUT_MS,
  MAX_TEXT_CHARS,
  createHttpError,
  stripMarkdownFences,
  type MultimodalInputBlock,
} from '../shared.js';
import { type SimulationSpec } from '../simulation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type VisualSpec } from '../visual/types.js';
import {
  ACTIVITY_RESPONSE_SCHEMA,
  ACTIVITY_SYSTEM_INSTRUCTION,
  buildActivityPrompt,
} from './prompt.js';
import {
  type ActivityGenerationResult,
  type ActivityType,
  type GenerateActivityRequest,
} from './types.js';
import {
  VALID_ACTIVITY_TYPES,
  buildActivityOfflineFallback,
  validateActivityResult,
} from './validator.js';

export type ActivityAiCaller = (params: {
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

export interface GenerateActivityOptions {
  aiCaller?: ActivityAiCaller;
  maxRetries?: number;
  forceOfflineFallback?: boolean;
}

export async function generateActivities(
  body: GenerateActivityRequest,
  options: GenerateActivityOptions = {},
): Promise<ActivityGenerationResult> {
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
  const visual =
    body.visual && typeof body.visual === 'object' && !Array.isArray(body.visual)
      ? (body.visual as Partial<VisualSpec>)
      : undefined;
  const sequence =
    body.sequence && typeof body.sequence === 'object' && !Array.isArray(body.sequence)
      ? (body.sequence as Partial<LearningSequenceResult>)
      : undefined;
  const simulation =
    body.simulation && typeof body.simulation === 'object' && !Array.isArray(body.simulation)
      ? (body.simulation as Partial<SimulationSpec>)
      : undefined;

  const rawTopic = typeof body.topicText === 'string' ? body.topicText.trim() : '';
  if (rawTopic.length > MAX_TEXT_CHARS) {
    throw createHttpError(
      400,
      `Text is too long. Please keep it under ${MAX_TEXT_CHARS.toLocaleString()} characters.`,
      'TEXT_TOO_LONG',
    );
  }

  let requestedTypes: ActivityType[] | undefined;
  if (Array.isArray(body.activityTypes) && body.activityTypes.length > 0) {
    const valid: ActivityType[] = [];
    for (const raw of body.activityTypes) {
      if (typeof raw !== 'string') continue;
      const t = raw.trim().toLowerCase() as ActivityType;
      if (!VALID_ACTIVITY_TYPES.has(t)) {
        throw createHttpError(
          400,
          `Unsupported activityType "${raw}". Allowed: ${[...VALID_ACTIVITY_TYPES].join(', ')}.`,
          'INVALID_ACTIVITY_TYPE',
        );
      }
      valid.push(t);
    }
    if (valid.length) requestedTypes = valid;
  }

  const countRaw = typeof body.count === 'number' && Number.isInteger(body.count) ? body.count : 4;
  const count = Math.max(1, Math.min(6, countRaw));

  const inferredTopic =
    rawTopic ||
    concept?.identification?.topic ||
    explanation?.topic ||
    teachingPlan?.topic ||
    simulation?.topic ||
    '';

  if (!inferredTopic) {
    throw createHttpError(
      400,
      'Please provide a topicText or structured lesson context to generate activities.',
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
      return buildActivityOfflineFallback({
        topicText: inferredTopic,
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
    const promptText = buildActivityPrompt({
      topicText: rawTopic || inferredTopic,
      requestedTypes,
      count,
      studentLevel,
      outputLanguage,
      concept,
      teachingPlan,
      explanation,
      visual,
      sequence,
      simulation,
      recoveryFeedback: recoveryFeedback.length > 0 ? recoveryFeedback : undefined,
    });

    const rawText = await caller({
      systemInstruction: ACTIVITY_SYSTEM_INSTRUCTION,
      inputBlocks: [{ type: 'text', text: promptText }],
      schema: ACTIVITY_RESPONSE_SCHEMA,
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

    const outcome = validateActivityResult(parsed, {
      topicFallback: inferredTopic.slice(0, 120),
      subjectFallback: concept?.identification?.subject || explanation?.subject || simulation?.subject || null,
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
    `The activity engine could not produce valid verified activities after retrying (${lastIssues.join('; ')}).`,
    'INVALID_AI_RESPONSE',
  );
}
