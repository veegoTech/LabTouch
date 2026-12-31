/**
 * LabTouch — Universal AI Concept Understanding Engine
 * Orchestrates input detection, secure file validation, universal prompt execution,
 * strict schema validation, automatic recovery retry, and honest offline fallback.
 */

import {
  GEMINI_TIMEOUT_MS,
  MAX_TEXT_CHARS,
  createHttpError,
  stripMarkdownFences,
  validateAndProcessUploadedFile,
  type MultimodalInputBlock,
} from '../shared.js';
import { callStructuredAi, getActiveProviderInfo } from '../providers.js';
import {
  CONCEPT_ANALYSIS_SCHEMA,
  CONCEPT_ANALYSIS_SYSTEM_INSTRUCTION,
  buildConceptAnalysisPrompt,
} from './prompt.js';
import {
  type AnalyzeConceptRequest,
  type ConceptAnalysisResult,
  type ConceptInputRecord,
  type ConceptInputType,
} from './types.js';
import { analyzeConceptOfflineFallback, validateConceptAnalysis } from './validator.js';

const ALLOWED_INPUT_TYPES = new Set<ConceptInputType>([
  'topic',
  'question',
  'paragraph',
  'pdf',
  'image',
  'notes',
  'hybrid',
]);

export type ConceptAiCaller = (params: {
  model: string;
  systemInstruction: string;
  inputBlocks: MultimodalInputBlock[];
  schema: Record<string, unknown>;
  timeoutMs: number;
}) => Promise<string>;

async function defaultAiCaller(params: {
  model: string;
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

/**
 * Classifies input type from structure/media without any subject-specific rules.
 */
export function detectInputType(
  rawText: string,
  fileKind: 'image' | 'pdf' | 'notes' | null,
  explicitHint?: unknown,
): ConceptInputType {
  if (typeof explicitHint === 'string' && ALLOWED_INPUT_TYPES.has(explicitHint as ConceptInputType)) {
    return explicitHint as ConceptInputType;
  }

  if (fileKind && rawText) return 'hybrid';
  if (fileKind === 'pdf') return 'pdf';
  if (fileKind === 'image') return 'image';
  if (fileKind === 'notes') return 'notes';

  const trimmed = rawText.trim();
  const lineCount = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;

  if (trimmed.endsWith('?') || /^(what|why|how|when|where|who|which|explain|compare|define)\b/i.test(trimmed)) {
    if (wordCount <= 40) return 'question';
  }
  if (lineCount >= 3 || /^[-*•\d]+[.)]\s/m.test(trimmed)) {
    return 'notes';
  }
  if (wordCount > 25) {
    return 'paragraph';
  }
  return 'topic';
}

export interface AnalyzeConceptOptions {
  aiCaller?: ConceptAiCaller;
  maxRetries?: number;
  forceOfflineFallback?: boolean;
}

export async function analyzeConcept(
  body: AnalyzeConceptRequest,
  options: AnalyzeConceptOptions = {},
): Promise<ConceptAnalysisResult> {
  const inputText = typeof body.inputText === 'string' ? body.inputText.trim() : '';
  const gradeLevel =
    typeof body.gradeLevel === 'string' && body.gradeLevel.trim()
      ? body.gradeLevel.trim().slice(0, 60)
      : null;
  const outputLanguage =
    typeof body.outputLanguage === 'string' && body.outputLanguage.trim()
      ? body.outputLanguage.trim().slice(0, 40)
      : 'English';
  const clarificationAnswer =
    typeof body.clarificationAnswer === 'string' && body.clarificationAnswer.trim()
      ? body.clarificationAnswer.trim().slice(0, 1_000)
      : null;
  const allowOfflineFallback = Boolean(body.allowOfflineFallback || options.forceOfflineFallback);

  if (inputText.length > MAX_TEXT_CHARS) {
    throw createHttpError(
      400,
      `Text is too long. Please keep it under ${MAX_TEXT_CHARS.toLocaleString()} characters.`,
      'TEXT_TOO_LONG',
    );
  }

  // Validate & normalize optional file (enforces 10 MB limit, MIME allowlist & magic bytes)
  const processedFile = validateAndProcessUploadedFile(body.file);

  if (!inputText && !processedFile) {
    throw createHttpError(
      400,
      'Please enter a topic, question, notes, or upload a supported file (PDF, image, TXT, MD, CSV).',
      'EMPTY_INPUT',
    );
  }

  const combinedTextForRecord =
    [inputText, processedFile?.decodedText || ''].filter(Boolean).join('\n\n') || null;
  const inputType = detectInputType(inputText, processedFile?.fileKind || null, body.inputType);

  const inputRecord: ConceptInputRecord = {
    type: inputType,
    original_content: combinedTextForRecord ? combinedTextForRecord.slice(0, MAX_TEXT_CHARS) : null,
    file_meta: processedFile
      ? {
          name: processedFile.safeName,
          mime_type: processedFile.mimeType,
          size_bytes: processedFile.byteSize,
        }
      : null,
    language: outputLanguage,
    declared_academic_level: gradeLevel,
    clarification_context: clarificationAnswer,
  };

  // Decide AI vs honest offline fallback
  const hasInjectedCaller = typeof options.aiCaller === 'function';
  const activeProvider = getActiveProviderInfo();
  if (!hasInjectedCaller && (options.forceOfflineFallback || !activeProvider.configured)) {
    if (allowOfflineFallback) {
      return analyzeConceptOfflineFallback(inputRecord, combinedTextForRecord || '');
    }
    throw createHttpError(
      503,
      'No AI provider is configured. Set AI_PROVIDER=ollama (free local), GROQ_API_KEY, OPENROUTER_API_KEY, or a billing-enabled GEMINI_API_KEY in .env.local — or pass allowOfflineFallback: true for limited structural analysis.',
      'AI_NOT_CONFIGURED',
    );
  }

  const caller = options.aiCaller || defaultAiCaller;
  const maxRetries = typeof options.maxRetries === 'number' ? Math.max(0, options.maxRetries) : 1;

  let recoveryFeedback: string[] = [];
  let lastIssues: string[] = [];

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const inputBlocks: MultimodalInputBlock[] = [];
    if (processedFile) {
      inputBlocks.push(processedFile.block);
    }

    inputBlocks.push({
      type: 'text',
      text: buildConceptAnalysisPrompt({
        inputType,
        topicText: inputText,
        fileName: processedFile?.safeName,
        gradeLevel: gradeLevel || 'Not specified',
        outputLanguage,
        clarificationAnswer: clarificationAnswer || undefined,
        recoveryFeedback: recoveryFeedback.length > 0 ? recoveryFeedback : undefined,
      }),
    });

    const rawText = await caller({
      model: activeProvider.model || 'default',
      systemInstruction: CONCEPT_ANALYSIS_SYSTEM_INSTRUCTION,
      inputBlocks,
      schema: CONCEPT_ANALYSIS_SCHEMA,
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
      lastIssues = ['Response was not valid JSON. Return ONLY raw valid JSON matching the schema.'];
      recoveryFeedback = lastIssues;
      continue;
    }

    const validation = validateConceptAnalysis(parsed, inputRecord);
    if (validation.ok && validation.result) {
      return validation.result;
    }

    lastIssues = validation.issues;
    recoveryFeedback = validation.issues;
  }

  throw createHttpError(
    502,
    `The concept analysis engine could not produce a valid structured response after retrying (${lastIssues.join('; ')}).`,
    'INVALID_AI_RESPONSE',
  );
}
