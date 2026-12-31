/**
 * LabTouch — Strict Runtime Validator & Universal Offline Structural Fallback
 * Validates AI JSON output before passing downstream (never fabricates facts).
 * Provides a 100% subject-agnostic heuristic fallback when GEMINI_API_KEY is absent.
 */

import {
  type AnalysisStatus,
  type ConceptAnalysisResult,
  type ConceptComponent,
  type ConceptInputRecord,
  type ConceptProcessStep,
  type DifficultyLevel,
  type RelationshipEdge,
  type RelationshipNode,
  type TerminologyEntry,
} from './types.js';

const VALID_STATUSES = new Set<AnalysisStatus>([
  'complete',
  'needs_clarification',
  'insufficient_input',
  'offline_limited',
]);
const VALID_DIFFICULTIES = new Set<DifficultyLevel>(['beginner', 'intermediate', 'advanced', 'unknown']);
const VALID_DEPTHS = new Set<'overview' | 'foundational' | 'detailed' | 'rigorous'>([
  'overview',
  'foundational',
  'detailed',
  'rigorous',
]);
const VALID_LOW_HIGH = new Set<'low' | 'medium' | 'high'>(['low', 'medium', 'high']);
const VALID_ABSTRACTNESS = new Set<'concrete' | 'moderate' | 'abstract'>([
  'concrete',
  'moderate',
  'abstract',
]);
const VALID_NONE_HIGH = new Set<'none' | 'low' | 'moderate' | 'high'>([
  'none',
  'low',
  'moderate',
  'high',
]);
const VALID_MATH_REQ = new Set<'none' | 'basic' | 'moderate' | 'advanced'>([
  'none',
  'basic',
  'moderate',
  'advanced',
]);

function asNullableString(val: unknown, maxLen = 600): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function asStringArray(val: unknown, maxItems = 15, maxLen = 240): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, maxLen);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out;
}

function clampConfidence(val: unknown, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.round(Math.max(0, Math.min(1, val)) * 100) / 100;
}

function asEnum<T extends string>(val: unknown, allowed: Set<T>, fallback: T | null): T | null {
  if (typeof val === 'string' && allowed.has(val as T)) {
    return val as T;
  }
  return fallback;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

export interface ValidationOutcome {
  ok: boolean;
  issues: string[];
  result: ConceptAnalysisResult | null;
}

export function validateConceptAnalysis(
  raw: unknown,
  inputRecord: ConceptInputRecord,
): ValidationOutcome {
  const issues: string[] = [];

  if (!isPlainObject(raw)) {
    return { ok: false, issues: ['Top-level response must be a JSON object.'], result: null };
  }

  for (const requiredKey of [
    'identification',
    'concept_analysis',
    'relationships',
    'learning_requirements',
  ]) {
    if (!isPlainObject(raw[requiredKey])) {
      issues.push(`Missing or invalid required object "${requiredKey}".`);
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues, result: null };
  }

  const idObj = raw.identification as Record<string, unknown>;
  const caObj = raw.concept_analysis as Record<string, unknown>;
  const relObj = raw.relationships as Record<string, unknown>;
  const lrObj = raw.learning_requirements as Record<string, unknown>;
  const clObj = isPlainObject(raw.clarification) ? raw.clarification : {};
  const confObj = isPlainObject(raw.confidence) ? raw.confidence : {};

  // Parse terminology
  const terminology: TerminologyEntry[] = [];
  if (Array.isArray(idObj.terminology)) {
    const seenTerms = new Set<string>();
    for (const item of idObj.terminology) {
      if (!isPlainObject(item)) continue;
      const term = asNullableString(item.term, 100);
      if (!term || seenTerms.has(term.toLowerCase())) continue;
      seenTerms.add(term.toLowerCase());
      terminology.push({
        term,
        definition: asNullableString(item.definition, 320),
      });
      if (terminology.length >= 16) break;
    }
  }

  // Parse components
  const components: ConceptComponent[] = [];
  if (Array.isArray(caObj.components)) {
    for (const item of caObj.components) {
      if (!isPlainObject(item)) continue;
      const name = asNullableString(item.name, 120);
      const role = asNullableString(item.role, 320);
      if (!name || !role) continue;
      components.push({ name, role });
      if (components.length >= 12) break;
    }
  }

  // Parse process steps
  const process: ConceptProcessStep[] = [];
  if (Array.isArray(caObj.process)) {
    caObj.process.forEach((item, idx) => {
      if (!isPlainObject(item) || process.length >= 12) return;
      const title = asNullableString(item.title, 140);
      const description = asNullableString(item.description, 400);
      if (!title && !description) return;
      const stepNum =
        typeof item.step === 'number' && Number.isInteger(item.step) && item.step > 0
          ? item.step
          : idx + 1;
      process.push({
        step: stepNum,
        title: title || `Step ${stepNum}`,
        description: description || '',
      });
    });
  }

  // Parse relationship nodes & validate edge references
  const concepts: RelationshipNode[] = [];
  const validNodeIds = new Set<string>();
  if (Array.isArray(relObj.concepts)) {
    for (const item of relObj.concepts) {
      if (!isPlainObject(item)) continue;
      const id = asNullableString(item.id, 40);
      const label = asNullableString(item.label, 120);
      if (!id || !label || validNodeIds.has(id)) continue;
      validNodeIds.add(id);
      concepts.push({
        id,
        label,
        role: asNullableString(item.role, 40) || 'supporting',
      });
      if (concepts.length >= 20) break;
    }
  }

  const connections: RelationshipEdge[] = [];
  if (Array.isArray(relObj.connections)) {
    for (const item of relObj.connections) {
      if (!isPlainObject(item)) continue;
      const from = asNullableString(item.from, 40);
      const to = asNullableString(item.to, 40);
      const type = asNullableString(item.type, 50);
      if (!from || !to || !type) continue;
      if (from === to) continue;
      if (!validNodeIds.has(from) || !validNodeIds.has(to)) continue;
      connections.push({
        from,
        to,
        type,
        label: asNullableString(item.label, 100),
      });
      if (connections.length >= 30) break;
    }
  }

  const rawStatus = asEnum<AnalysisStatus>(raw.status, VALID_STATUSES, 'complete') || 'complete';
  const clarificationNeeded =
    Boolean(clObj.needed) || rawStatus === 'needs_clarification';
  const clarificationQuestion = asNullableString(clObj.question, 320);

  let finalStatus: AnalysisStatus = rawStatus;
  if (clarificationNeeded && rawStatus === 'complete') {
    finalStatus = 'needs_clarification';
  }

  const subject = asNullableString(idObj.subject, 120);
  const topic = asNullableString(idObj.topic, 160);
  const coreIdea = asNullableString(caObj.core_idea, 600);

  // Trigger retry if AI returned a "complete" analysis with essentially empty core understanding
  if (finalStatus === 'complete' && !subject && !topic && !coreIdea) {
    issues.push(
      'Status is "complete" but identification.subject, identification.topic, and concept_analysis.core_idea are all empty.',
    );
    return { ok: false, issues, result: null };
  }

  if (finalStatus === 'needs_clarification' && !clarificationQuestion) {
    issues.push('Status is "needs_clarification" but clarification.question is missing.');
    return { ok: false, issues, result: null };
  }

  const difficulty =
    asEnum<DifficultyLevel>(idObj.difficulty, VALID_DIFFICULTIES, 'unknown') || 'unknown';
  const recommendedLevel =
    asEnum<DifficultyLevel>(lrObj.recommended_level, VALID_DIFFICULTIES, difficulty) || difficulty;

  const result: ConceptAnalysisResult = {
    schema_version: '1.0',
    status: finalStatus,
    analysis_mode: 'ai',
    input: inputRecord,
    identification: {
      subject,
      topic,
      subtopic: asNullableString(idObj.subtopic, 160),
      subtopics: asStringArray(idObj.subtopics, 12, 140),
      concept_categories: asStringArray(idObj.concept_categories, 10, 60),
      academic_level:
        asNullableString(idObj.academic_level, 80) || inputRecord.declared_academic_level,
      difficulty,
      terminology,
    },
    concept_analysis: {
      core_idea: coreIdea,
      importance: asNullableString(caObj.importance, 480),
      problem_solved: asNullableString(caObj.problem_solved, 480),
      how_it_works: asNullableString(caObj.how_it_works, 800),
      components,
      component_connections: asStringArray(caObj.component_connections, 12, 260),
      rules_or_principles: asStringArray(caObj.rules_or_principles, 12, 260),
      process,
      applications: asStringArray(caObj.applications, 10, 220),
      misconceptions: asStringArray(caObj.misconceptions, 10, 260),
    },
    relationships: {
      main_concept: asNullableString(relObj.main_concept, 160) || topic,
      concepts,
      connections,
    },
    learning_requirements: {
      recommended_level: recommendedLevel,
      recommended_depth: asEnum(lrObj.recommended_depth, VALID_DEPTHS, null),
      complexity: asEnum(lrObj.complexity, VALID_LOW_HIGH, null),
      abstractness: asEnum(lrObj.abstractness, VALID_ABSTRACTNESS, null),
      practical_requirement: asEnum(lrObj.practical_requirement, VALID_NONE_HIGH, null),
      mathematical_requirement: asEnum(lrObj.mathematical_requirement, VALID_MATH_REQ, null),
      required_knowledge: asStringArray(lrObj.required_knowledge, 10, 180),
      learning_objectives: asStringArray(lrObj.learning_objectives, 8, 220),
    },
    clarification: {
      needed: clarificationNeeded,
      reason: asNullableString(clObj.reason, 280),
      question: clarificationQuestion,
      suggested_interpretations: asStringArray(clObj.suggested_interpretations, 5, 160),
    },
    confidence: {
      subject_identification: clampConfidence(confObj.subject_identification, subject ? 0.6 : 0.2),
      concept_understanding: clampConfidence(confObj.concept_understanding, coreIdea ? 0.6 : 0.2),
      ambiguity: clampConfidence(confObj.ambiguity, clarificationNeeded ? 0.8 : 0.15),
    },
    warnings: asStringArray(raw.warnings, 8, 260),
  };

  return { ok: true, issues: [], result };
}

/**
 * 100% subject-agnostic heuristic fallback used ONLY when GEMINI_API_KEY is missing
 * and caller explicitly opts into allowOfflineFallback: true.
 * Never fabricates subject facts — leaves AI-dependent fields null with honest confidence.
 */
export function analyzeConceptOfflineFallback(
  inputRecord: ConceptInputRecord,
  extractedText: string,
): ConceptAnalysisResult {
  const clean = extractedText.trim();
  const words = clean ? clean.split(/\s+/).filter(Boolean) : [];
  const sentences = clean
    ? clean
        .split(/[\n.!?]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 3)
    : [];

  const isSingleTerm = words.length > 0 && words.length <= 2 && inputRecord.type === 'topic';
  const hasClarification = Boolean(inputRecord.clarification_context);
  const needsClarification = isSingleTerm && !hasClarification;

  // Detect generic cognitive cues strictly from text syntax/structure (NO subject dictionaries)
  const inferredCategories: string[] = [];
  if (/[=+\-*/^√∑∫]|equation|formula|calculate|ratio/i.test(clean)) {
    inferredCategories.push('mathematical');
  }
  if (/\b(step|first|then|next|finally|stage|cycle|phase|process)\b/i.test(clean)) {
    inferredCategories.push('process-based', 'sequential');
  }
  if (/\b(because|therefore|causes?|leads? to|effect|impact|result)\b/i.test(clean)) {
    inferredCategories.push('cause-and-effect');
  }
  if (/\b(compare|versus|vs\.?|difference|similar)\b/i.test(clean)) {
    inferredCategories.push('comparative');
  }
  if (/\b(what is|define|meaning)\b/i.test(clean)) {
    inferredCategories.push('definition-based');
  }

  const topicGuess = clean ? sentences[0]?.slice(0, 120) || clean.slice(0, 120) : null;
  const subtopics = sentences.length > 1 ? sentences.slice(1, 5).map((s) => s.slice(0, 90)) : [];

  // Build minimal structural relationship graph from extracted text sentences only
  const nodes: RelationshipNode[] = [];
  const edges: RelationshipEdge[] = [];
  if (topicGuess) {
    nodes.push({ id: 'c1', label: topicGuess, role: 'main' });
    subtopics.forEach((st, idx) => {
      const nid = `c${idx + 2}`;
      nodes.push({ id: nid, label: st, role: 'subtopic' });
      edges.push({ from: 'c1', to: nid, type: 'part_of', label: null });
    });
  }

  const warnings = [
    'Gemini AI is not configured on this server. Returned a structural, non-fabricated offline analysis only.',
  ];
  if (inputRecord.type === 'pdf' || inputRecord.type === 'image') {
    warnings.push('PDF and image content extraction requires Gemini AI Mode.');
  }

  return {
    schema_version: '1.0',
    status: needsClarification ? 'needs_clarification' : 'offline_limited',
    analysis_mode: 'offline_fallback',
    input: inputRecord,
    identification: {
      subject: null,
      topic: topicGuess,
      subtopic: null,
      subtopics,
      concept_categories: inferredCategories,
      academic_level: inputRecord.declared_academic_level,
      difficulty: 'unknown',
      terminology: [],
    },
    concept_analysis: {
      core_idea: null,
      importance: null,
      problem_solved: null,
      how_it_works: null,
      components: [],
      component_connections: [],
      rules_or_principles: [],
      process: [],
      applications: [],
      misconceptions: [],
    },
    relationships: {
      main_concept: topicGuess,
      concepts: nodes,
      connections: edges,
    },
    learning_requirements: {
      recommended_level: 'unknown',
      recommended_depth: null,
      complexity: null,
      abstractness: null,
      practical_requirement: null,
      mathematical_requirement: inferredCategories.includes('mathematical') ? 'basic' : null,
      required_knowledge: [],
      learning_objectives: [],
    },
    clarification: {
      needed: needsClarification,
      reason: needsClarification
        ? 'The input is very short and could refer to multiple contexts or subtopics.'
        : null,
      question: needsClarification
        ? `Could you clarify which aspect or context of "${clean}" you want to learn about (for example, the subject or a specific question)?`
        : null,
      suggested_interpretations: [],
    },
    confidence: {
      subject_identification: 0,
      concept_understanding: clean ? 0.15 : 0,
      ambiguity: needsClarification ? 0.7 : 0.3,
    },
    warnings,
  };
}
