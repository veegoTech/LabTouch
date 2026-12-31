/**
 * LabTouch — Universal Explanation Validator & Honest Offline Fallback
 * Validates structured explanation JSON before returning to clients.
 * Offline fallback organizes ONLY verified supplied concept data — never fabricates facts.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import {
  type CommonMistakeItem,
  type ExplanationCodeBlock,
  type ExplanationExample,
  type ExplanationResult,
  type ExplanationSection,
  type ExplanationStep,
  type ExplanationTable,
  type ExplanationTerm,
  type KnowledgeCheckItem,
  type VisualReference,
} from './types.js';

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

function asNullableString(val: unknown, maxLen = 1200): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function asStringArray(val: unknown, maxItems = 12, maxLen = 360): string[] {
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

function normalizeTable(raw: unknown): ExplanationTable | null {
  if (!isPlainObject(raw)) return null;
  const headers = asStringArray(raw.headers, 8, 80);
  if (headers.length === 0 || !Array.isArray(raw.rows)) return null;
  const rows: string[][] = [];
  for (const row of raw.rows) {
    if (!Array.isArray(row)) continue;
    const cells = row.slice(0, headers.length).map((cell) =>
      typeof cell === 'string' || typeof cell === 'number' ? String(cell).trim().slice(0, 220) : '',
    );
    while (cells.length < headers.length) cells.push('');
    if (cells.some((c) => c.length > 0)) rows.push(cells);
    if (rows.length >= 16) break;
  }
  if (rows.length === 0) return null;
  return {
    caption: asNullableString(raw.caption, 140),
    headers,
    rows,
  };
}

function normalizeCodeBlocks(raw: unknown): ExplanationCodeBlock[] {
  if (!Array.isArray(raw)) return [];
  const out: ExplanationCodeBlock[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const code = typeof item.code === 'string' ? item.code.replace(/\r\n/g, '\n').trimEnd().slice(0, 4000) : '';
    if (!code.trim()) continue;
    out.push({
      language: asNullableString(item.language, 40) || 'text',
      caption: asNullableString(item.caption, 180),
      code,
    });
    if (out.length >= 4) break;
  }
  return out;
}

export interface ExplanationValidationOutcome {
  ok: boolean;
  issues: string[];
  result: ExplanationResult | null;
}

export function validateExplanation(
  raw: unknown,
  context: {
    topicFallback: string;
    subjectFallback: string | null;
    language: string;
    studentLevel: StudentLevel;
    levelSource: 'explicit' | 'concept_recommendation' | 'default_fallback';
    studentQuestion: string | null;
    extraWarnings?: string[];
  },
): ExplanationValidationOutcome {
  const issues: string[] = [];

  if (!isPlainObject(raw)) {
    return { ok: false, issues: ['Top-level response must be a JSON object.'], result: null };
  }
  if (!isPlainObject(raw.explanation)) {
    issues.push('Missing or invalid "explanation" object.');
    return { ok: false, issues, result: null };
  }

  const exp = raw.explanation as Record<string, unknown>;

  const key_terms: ExplanationTerm[] = [];
  if (Array.isArray(exp.key_terms)) {
    for (const item of exp.key_terms) {
      if (!isPlainObject(item)) continue;
      const term = asNullableString(item.term, 100);
      const meaning = asNullableString(item.meaning, 360);
      if (!term || !meaning) continue;
      key_terms.push({ term, meaning });
      if (key_terms.length >= 14) break;
    }
  }

  const sections: ExplanationSection[] = [];
  if (Array.isArray(exp.sections)) {
    for (const item of exp.sections) {
      if (!isPlainObject(item)) continue;
      const heading = asNullableString(item.heading, 160);
      const content = asNullableString(item.content, 2400) || '';
      const bullets = asStringArray(item.bullets, 10, 320);
      const formulas = asStringArray(item.formulas, 8, 220);
      const code_blocks = normalizeCodeBlocks(item.code_blocks);
      const table = normalizeTable(item.table);
      if (!heading) continue;
      if (!content && bullets.length === 0 && formulas.length === 0 && code_blocks.length === 0 && !table) {
        continue;
      }
      sections.push({ heading, content, bullets, formulas, code_blocks, table });
      if (sections.length >= 10) break;
    }
  }

  const real_world_examples: ExplanationExample[] = [];
  if (Array.isArray(exp.real_world_examples)) {
    for (const item of exp.real_world_examples) {
      if (!isPlainObject(item)) continue;
      const title = asNullableString(item.title, 140);
      const description = asNullableString(item.description, 480);
      if (!title || !description) continue;
      real_world_examples.push({ title, description });
      if (real_world_examples.length >= 6) break;
    }
  }

  const step_by_step: ExplanationStep[] = [];
  if (Array.isArray(exp.step_by_step)) {
    exp.step_by_step.forEach((item, idx) => {
      if (!isPlainObject(item) || step_by_step.length >= 10) return;
      const title = asNullableString(item.title, 140);
      const description = asNullableString(item.description, 480);
      if (!title && !description) return;
      const stepNum =
        typeof item.step === 'number' && Number.isInteger(item.step) && item.step > 0
          ? item.step
          : idx + 1;
      step_by_step.push({
        step: stepNum,
        title: title || `Step ${stepNum}`,
        description: description || '',
      });
    });
  }

  const common_mistakes: CommonMistakeItem[] = [];
  if (Array.isArray(exp.common_mistakes)) {
    for (const item of exp.common_mistakes) {
      if (!isPlainObject(item)) continue;
      const mistake = asNullableString(item.mistake, 320);
      const correction = asNullableString(item.correction, 380);
      if (!mistake || !correction) continue;
      common_mistakes.push({ mistake, correction });
      if (common_mistakes.length >= 6) break;
    }
  }

  const visual_references: VisualReference[] = [];
  if (Array.isArray(raw.visual_references)) {
    for (const item of raw.visual_references) {
      if (!isPlainObject(item)) continue;
      const target_engine = asNullableString(item.target_engine, 60);
      const method = asNullableString(item.method, 60);
      const title = asNullableString(item.title, 160);
      const ctx = asNullableString(item.context, 420);
      if (!target_engine || !method || !title || !ctx) continue;
      visual_references.push({
        target_engine,
        method,
        title,
        context: ctx,
        key_items: asStringArray(item.key_items, 8, 160),
        variables_or_dates: asStringArray(item.variables_or_dates, 8, 120),
      });
      if (visual_references.length >= 8) break;
    }
  }

  const knowledge_check: KnowledgeCheckItem[] = [];
  if (Array.isArray(raw.knowledge_check)) {
    for (const item of raw.knowledge_check) {
      if (!isPlainObject(item)) continue;
      const question = asNullableString(item.question, 360);
      const answer = asNullableString(item.answer, 480);
      if (!question || !answer) continue;
      knowledge_check.push({
        question,
        hint: asNullableString(item.hint, 240),
        answer,
      });
      if (knowledge_check.length >= 6) break;
    }
  }

  const introduction = asNullableString(exp.introduction, 900);
  const definition = asNullableString(exp.definition, 900);
  const importance = asNullableString(exp.importance, 700);
  const how_it_works = asNullableString(exp.how_it_works, 1200);
  const summary = asNullableString(exp.summary, 900);

  if (!introduction && !definition && !how_it_works && sections.length === 0) {
    issues.push(
      'Explanation must contain meaningful content in at least one of introduction, definition, how_it_works, or sections.',
    );
    return { ok: false, issues, result: null };
  }

  return {
    ok: true,
    issues: [],
    result: {
      schema_version: '1.0',
      generation_mode: 'ai',
      topic: asNullableString(raw.topic, 160) || context.topicFallback,
      subject: asNullableString(raw.subject, 100) || context.subjectFallback,
      language: context.language,
      student_level: context.studentLevel,
      level_source: context.levelSource,
      student_question: context.studentQuestion,
      explanation: {
        introduction,
        definition,
        importance,
        how_it_works,
        key_terms,
        sections,
        real_world_examples,
        step_by_step,
        important_points: asStringArray(exp.important_points, 10, 320),
        common_mistakes,
        summary,
      },
      visual_references,
      knowledge_check,
      learning_objectives: asStringArray(raw.learning_objectives, 8, 220),
      warnings: [...(context.extraWarnings || []), ...asStringArray(raw.warnings, 6, 260)],
    },
  };
}

/**
 * Honest, subject-agnostic offline fallback.
 * Surfaces ONLY verified data present in the supplied concept/teachingPlan —
 * never fabricates historical dates, equations, or explanations.
 */
export function buildExplanationOfflineFallback(params: {
  topicText: string;
  concept?: Partial<ConceptAnalysisResult>;
  teachingPlan?: Partial<TeachingSelectionResult>;
  studentLevel: StudentLevel;
  levelSource: 'explicit' | 'concept_recommendation' | 'default_fallback';
  language: string;
  studentQuestion: string | null;
}): ExplanationResult {
  const c = params.concept;
  const topic = c?.identification?.topic || params.topicText.slice(0, 120) || 'Topic';
  const subject = c?.identification?.subject || null;
  const ca = c?.concept_analysis;

  const key_terms: ExplanationTerm[] = (c?.identification?.terminology || [])
    .filter((t): t is { term: string; definition: string } => Boolean(t.term && t.definition))
    .map((t) => ({ term: t.term, meaning: t.definition }));

  const sections: ExplanationSection[] = [];
  if (ca?.components?.length) {
    sections.push({
      heading: 'Main Components',
      content: 'Key parts identified in the supplied concept analysis:',
      bullets: ca.components.map((cmp) => `${cmp.name}: ${cmp.role}`),
      formulas: [],
      code_blocks: [],
      table: null,
    });
  }
  if (ca?.rules_or_principles?.length) {
    sections.push({
      heading: 'Key Rules & Principles',
      content: 'Core rules noted in the concept analysis:',
      bullets: ca.rules_or_principles,
      formulas: [],
      code_blocks: [],
      table: null,
    });
  }

  const visual_references: VisualReference[] = [];
  const planMethods = [
    ...(params.teachingPlan?.teaching_plan?.primary_methods || []),
    ...(params.teachingPlan?.teaching_plan?.secondary_methods || []),
  ];
  for (const m of planMethods) {
    if (m.downstream_brief?.target_engine === 'explanation_engine') continue;
    visual_references.push({
      target_engine: m.downstream_brief?.target_engine || 'diagram_engine',
      method: m.method,
      title: m.label,
      context: m.downstream_brief?.goal || m.reason,
      key_items: m.downstream_brief?.focus_points || [],
      variables_or_dates: [],
    });
  }

  return {
    schema_version: '1.0',
    generation_mode: 'offline_fallback',
    topic,
    subject,
    language: params.language,
    student_level: params.studentLevel,
    level_source: params.levelSource,
    student_question: params.studentQuestion,
    explanation: {
      introduction: null,
      definition: ca?.core_idea || null,
      importance: ca?.importance || null,
      how_it_works: ca?.how_it_works || null,
      key_terms,
      sections,
      real_world_examples: (ca?.applications || []).map((app, i) => ({
        title: `Application ${i + 1}`,
        description: app,
      })),
      step_by_step: (ca?.process || []).map((p) => ({
        step: p.step,
        title: p.title,
        description: p.description,
      })),
      important_points: c?.identification?.subtopics || [],
      common_mistakes: (ca?.misconceptions || []).map((m) => ({
        mistake: m,
        correction: 'Review this point with your teacher or enable AI Mode for a detailed correction.',
      })),
      summary: ca?.core_idea || null,
    },
    visual_references,
    knowledge_check: [],
    learning_objectives: c?.learning_requirements?.learning_objectives || [],
    warnings: [
      'AI provider is not configured — showing only structured data already present in your concept input without fabricating additional facts.',
    ],
  };
}
