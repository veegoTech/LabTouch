/**
 * LabTouch — AI Video Explanation Engine Orchestrator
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
import { VIDEO_PLAN_SCHEMA, VIDEO_SYSTEM_INSTRUCTION, buildVideoPrompt } from './prompt.js';
import { createVideoRenderJob, getVideoRenderJob } from './provider.js';
import {
  type PlanVideoRequest,
  type RenderVideoRequest,
  type VideoMode,
  type VideoPlanResult,
  type VideoRenderJob,
} from './types.js';
import { buildVideoOfflineFallback, validateVideoPlan } from './validator.js';

export type VideoAiCaller = (params: {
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

export interface PlanVideoOptions {
  aiCaller?: VideoAiCaller;
  maxRetries?: number;
  forceOfflineFallback?: boolean;
}

export async function planVideoLesson(
  body: PlanVideoRequest,
  options: PlanVideoOptions = {},
): Promise<VideoPlanResult> {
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
      'Please provide a topicText or structured lesson context to plan a video lesson.',
      'EMPTY_INPUT',
    );
  }

  const durationPreference =
    body.durationPreference === 'short' || body.durationPreference === 'detailed'
      ? body.durationPreference
      : 'standard';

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
      return buildVideoOfflineFallback({
        topicText: inferredTopic,
        studentLevel,
        language: outputLanguage,
        attachedVisual: visual,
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
    const promptText = buildVideoPrompt({
      topicText: rawTopic || inferredTopic,
      studentLevel,
      outputLanguage,
      durationPreference,
      concept,
      teachingPlan,
      explanation,
      visual,
      sequence,
      simulation,
      recoveryFeedback: recoveryFeedback.length > 0 ? recoveryFeedback : undefined,
    });

    const rawText = await caller({
      systemInstruction: VIDEO_SYSTEM_INSTRUCTION,
      inputBlocks: [{ type: 'text', text: promptText }],
      schema: VIDEO_PLAN_SCHEMA,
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

    const outcome = validateVideoPlan(parsed, {
      topicFallback: inferredTopic.slice(0, 120),
      subjectFallback: concept?.identification?.subject || explanation?.subject || simulation?.subject || null,
      language: outputLanguage,
      studentLevel,
      attachedVisual: visual,
    });

    if (outcome.ok && outcome.result) {
      return outcome.result;
    }

    lastIssues = outcome.issues;
    recoveryFeedback = outcome.issues;
  }

  throw createHttpError(
    502,
    `The video planner could not produce a valid scene plan after retrying (${lastIssues.join('; ')}).`,
    'INVALID_AI_RESPONSE',
  );
}

export function renderVideoLesson(body: RenderVideoRequest): VideoRenderJob {
  if (!body || !body.plan || typeof body.plan !== 'object' || !Array.isArray(body.plan.scenes)) {
    throw createHttpError(400, 'Please supply a valid video "plan" object with scenes.', 'INVALID_PLAN');
  }
  const mode: VideoMode = body.mode === 'external' ? 'external' : 'browser';
  return createVideoRenderJob(body.plan, mode);
}

export function getVideoStatus(jobId: string): VideoRenderJob {
  const job = getVideoRenderJob(jobId);
  if (!job) {
    throw createHttpError(404, `Video render job "${jobId}" not found.`, 'JOB_NOT_FOUND');
  }
  return job;
}
