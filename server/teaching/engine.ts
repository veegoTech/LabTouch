/**
 * LabTouch — Intelligent Teaching Method Selector Engine
 * Consumes structured ConceptAnalysisResult from Prompt 2, adapts to student level,
 * executes universal AI selection with retry recovery, and falls back to the
 * subject-agnostic concept-trait scoring engine when AI is unavailable.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { callStructuredAi, getActiveProviderInfo } from '../providers.js';
import {
  GEMINI_TIMEOUT_MS,
  createHttpError,
  stripMarkdownFences,
  type MultimodalInputBlock,
} from '../shared.js';
import {
  TEACHING_SELECTOR_SCHEMA,
  TEACHING_SELECTOR_SYSTEM_INSTRUCTION,
  buildTeachingSelectorPrompt,
} from './prompt.js';
import {
  type LearningPreferences,
  type SelectTeachingMethodsRequest,
  type StudentLevel,
  type TeachingSelectionResult,
} from './types.js';
import { selectTeachingMethodsHeuristic, validateTeachingSelection } from './validator.js';

export type TeachingAiCaller = (params: {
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
    thinkingLevel: 'low',
    timeoutMs: params.timeoutMs,
  });
}

function resolveStudentLevel(
  explicitLevel: unknown,
  concept: Partial<ConceptAnalysisResult>,
): { level: StudentLevel; source: 'explicit' | 'concept_recommendation' | 'default_fallback' } {
  const parseLevel = (val: unknown): StudentLevel | null => {
    if (typeof val !== 'string') return null;
    const lower = val.trim().toLowerCase();
    if (lower === 'beginner' || lower === 'intermediate' || lower === 'advanced') {
      return lower;
    }
    return null;
  };

  const fromReq = parseLevel(explicitLevel);
  if (fromReq) return { level: fromReq, source: 'explicit' };

  const fromConcept =
    parseLevel(concept.learning_requirements?.recommended_level) ||
    parseLevel(concept.identification?.difficulty);
  if (fromConcept) return { level: fromConcept, source: 'concept_recommendation' };

  return { level: 'beginner', source: 'default_fallback' };
}

function hasUsableConceptData(concept: unknown): concept is Partial<ConceptAnalysisResult> {
  if (!concept || typeof concept !== 'object' || Array.isArray(concept)) return false;
  const c = concept as Partial<ConceptAnalysisResult>;
  return Boolean(
    c.identification?.topic ||
      c.identification?.subject ||
      c.concept_analysis?.core_idea ||
      c.relationships?.main_concept ||
      c.input?.original_content,
  );
}

export interface SelectTeachingOptions {
  aiCaller?: TeachingAiCaller;
  maxRetries?: number;
  forceHeuristicFallback?: boolean;
}

export async function selectTeachingMethods(
  body: SelectTeachingMethodsRequest,
  options: SelectTeachingOptions = {},
): Promise<TeachingSelectionResult> {
  if (!hasUsableConceptData(body.concept)) {
    throw createHttpError(
      400,
      'Please provide a structured "concept" object containing at least a topic, subject, core_idea, or original_content.',
      'INVALID_CONCEPT_INPUT',
    );
  }

  const concept = body.concept;
  const warnings: string[] = [];

  if (!concept.concept_analysis?.core_idea) {
    warnings.push('Concept analysis is missing concept_analysis.core_idea; selection relies on available fields.');
  }
  if (!concept.identification?.concept_categories?.length) {
    warnings.push('Concept categories were not provided; method scoring inferred traits from available metadata.');
  }

  const { level: studentLevel, source: levelSource } = resolveStudentLevel(body.studentLevel, concept);
  const outputLanguage =
    typeof body.outputLanguage === 'string' && body.outputLanguage.trim()
      ? body.outputLanguage.trim().slice(0, 40)
      : concept.input?.language || 'English';
  const preferences: LearningPreferences | undefined =
    body.preferences && typeof body.preferences === 'object' ? body.preferences : undefined;
  const allowOfflineFallback = Boolean(body.allowOfflineFallback || options.forceHeuristicFallback);

  const hasInjectedCaller = typeof options.aiCaller === 'function';
  const activeProvider = getActiveProviderInfo();

  if (!hasInjectedCaller && (options.forceHeuristicFallback || !activeProvider.configured)) {
    if (allowOfflineFallback) {
      return selectTeachingMethodsHeuristic({
        concept,
        studentLevel,
        levelSource,
        preferences,
        warnings,
      });
    }
    throw createHttpError(
      503,
      'No AI provider is configured. Configure Ollama/Groq/OpenRouter/Gemini in .env.local — or pass allowOfflineFallback: true to use the concept-trait scoring fallback.',
      'AI_NOT_CONFIGURED',
    );
  }

  const caller = options.aiCaller || defaultAiCaller;
  const maxRetries = typeof options.maxRetries === 'number' ? Math.max(0, options.maxRetries) : 1;

  let recoveryFeedback: string[] = [];
  let lastIssues: string[] = [];

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const promptText = buildTeachingSelectorPrompt({
      concept,
      studentLevel,
      preferences,
      outputLanguage,
      recoveryFeedback: recoveryFeedback.length > 0 ? recoveryFeedback : undefined,
    });

    let rawText = '';
    try {
      rawText = await caller({
        systemInstruction: TEACHING_SELECTOR_SYSTEM_INSTRUCTION,
        inputBlocks: [{ type: 'text', text: promptText }],
        schema: TEACHING_SELECTOR_SCHEMA,
        timeoutMs: GEMINI_TIMEOUT_MS,
      });
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      // On provider rate-limit/outage (429/503/504), gracefully use verified heuristic selector
      // so students never hit a dead-end error screen!
      if (!hasInjectedCaller && (status === 429 || status === 503 || status === 504)) {
        return selectTeachingMethodsHeuristic({
          concept,
          studentLevel,
          levelSource,
          preferences,
          warnings: [...warnings, `AI provider temporarily busy (${status}) — used instant deterministic teaching selector.`],
        });
      }
      throw err;
    }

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

    const validation = validateTeachingSelection(parsed, {
      concept,
      studentLevel,
      levelSource,
      preferences,
      warnings,
    });
    if (validation.ok && validation.result) {
      return validation.result;
    }

    lastIssues = validation.issues;
    recoveryFeedback = validation.issues;
  }

  throw createHttpError(
    502,
    `The teaching method selector could not produce a valid plan after retrying (${lastIssues.join('; ')}).`,
    'INVALID_AI_RESPONSE',
  );
}
