/**
 * LabTouch — Strict Assessment Validator & Honest Offline Fallback
 */

import { compileNamedExpression } from '../../js/safe-math.js';
import { type StudentLevel } from '../teaching/types.js';
import { type LocalizedText } from '../visual/types.js';
import {
  type AssessmentMode,
  type AssessmentQuestion,
  type AssessmentQuestionType,
  type AssessmentResult,
  type LearningObjective,
} from './types.js';

export const VALID_QUESTION_TYPES = new Set<AssessmentQuestionType>([
  'mcq_single',
  'mcq_multi',
  'true_false',
  'fill_blank',
  'matching',
  'ordering',
  'short_answer',
  'descriptive',
  'problem_solving',
  'diagram_based',
  'scenario',
  'practical_application',
  'code_based',
]);

export const VALID_ASSESSMENT_MODES = new Set<AssessmentMode>(['practice', 'test', 'revision', 'adaptive']);
const VALID_LEVELS = new Set<StudentLevel>(['beginner', 'intermediate', 'advanced']);

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function asStr(v: unknown, maxLen = 500): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, maxLen) : null;
}

function asI18n(v: unknown): LocalizedText | undefined {
  if (!isObj(v)) return undefined;
  const out: LocalizedText = {};
  if (typeof v.en === 'string' && v.en.trim()) out.en = v.en.trim().slice(0, 400);
  if (typeof v.ta === 'string' && v.ta.trim()) out.ta = v.ta.trim().slice(0, 400);
  return Object.keys(out).length ? out : undefined;
}

function asStrArr(v: unknown, maxItems = 10, maxLen = 220): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((x) => x.trim().slice(0, maxLen))
    .slice(0, maxItems);
}

export interface AssessmentValidationOutcome {
  ok: boolean;
  issues: string[];
  result: AssessmentResult | null;
}

export function validateAssessmentResult(
  raw: unknown,
  ctx: {
    topicFallback: string;
    subjectFallback: string | null;
    language: string;
    studentLevel: StudentLevel;
    mode: AssessmentMode;
    timeLimitSeconds: number | null;
  },
): AssessmentValidationOutcome {
  const errors: string[] = [];
  const warnings: string[] = [];
  const checked_rules = [
    'question_type_allowlist',
    'duplicate_prompt_check',
    'objective_mapping_check',
    'answer_key_integrity',
    'safe_formula_verification',
  ];

  if (!isObj(raw)) {
    return { ok: false, issues: ['Top-level assessment must be a JSON object.'], result: null };
  }

  const topic = asStr(raw.topic, 160) || ctx.topicFallback;
  const subject = asStr(raw.subject, 80) || ctx.subjectFallback;
  const title = asStr(raw.title, 180) || `${topic} Assessment`;

  const objectives: LearningObjective[] = (Array.isArray(raw.learning_objectives) ? raw.learning_objectives : [])
    .filter((o): o is Record<string, unknown> => isObj(o))
    .map((o, i) => ({
      id: asStr(o.id, 30) || `OBJ_${i + 1}`,
      label: asStr(o.label, 200) || `Understand key aspect ${i + 1} of ${topic}`,
      concept_tag: asStr(o.concept_tag, 80) || `concept_${i + 1}`,
    }));
  if (objectives.length === 0) {
    objectives.push({ id: 'OBJ_1', label: `Demonstrate understanding of ${topic}`, concept_tag: topic.toLowerCase().slice(0, 40) });
  }
  const objIds = new Set(objectives.map((o) => o.id));

  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
  if (rawQuestions.length === 0) {
    return { ok: false, issues: ['Assessment must include at least one question.'], result: null };
  }

  const questions: AssessmentQuestion[] = [];
  const seenPrompts = new Set<string>();
  const seenIds = new Set<string>();

  for (let i = 0; i < rawQuestions.length; i++) {
    const rq = rawQuestions[i];
    if (!isObj(rq)) continue;
    const typeRaw = asStr(rq.question_type, 40) as AssessmentQuestionType | null;
    if (!typeRaw || !VALID_QUESTION_TYPES.has(typeRaw)) {
      warnings.push(`Skipped question #${i + 1} with unsupported type "${String(rq.question_type)}".`);
      continue;
    }
    const prompt = asStr(rq.prompt, 700);
    if (!prompt) {
      errors.push(`Question #${i + 1} is missing prompt text.`);
      continue;
    }
    const promptKey = prompt.toLowerCase();
    if (seenPrompts.has(promptKey)) {
      warnings.push(`Skipped duplicate question: "${prompt.slice(0, 50)}".`);
      continue;
    }
    seenPrompts.add(promptKey);

    let qid = asStr(rq.question_id, 40) || `Q${i + 1}`;
    if (seenIds.has(qid)) qid = `${qid}_${i + 1}`;
    seenIds.add(qid);

    const diffRaw = asStr(rq.difficulty, 20) as StudentLevel | null;
    const difficulty: StudentLevel = diffRaw && VALID_LEVELS.has(diffRaw) ? diffRaw : ctx.studentLevel;
    const objectiveId = asStr(rq.objective_id, 30);
    const resolvedObjId = objectiveId && objIds.has(objectiveId) ? objectiveId : objectives[0].id;
    const conceptTag =
      asStr(rq.concept_tag, 80) || objectives.find((o) => o.id === resolvedObjId)?.concept_tag || topic;

    const maxMarks =
      typeof rq.max_marks === 'number' && Number.isFinite(rq.max_marks) && rq.max_marks >= 1
        ? Math.min(20, Math.round(rq.max_marks))
        : typeRaw === 'descriptive' || typeRaw === 'problem_solving' || typeRaw === 'code_based'
          ? 4
          : 2;

    const q: AssessmentQuestion = {
      question_id: qid,
      question_type: typeRaw,
      difficulty,
      objective_id: resolvedObjId,
      concept_tag: conceptTag,
      prompt,
      prompt_i18n: asI18n(rq.prompt_i18n),
      code_snippet: asStr(rq.code_snippet, 1200),
      diagram_note: asStr(rq.diagram_note, 360),
      max_marks: maxMarks,
      hint: asStr(rq.hint, 280) || 'Recall the core rule behind this concept.',
      explanation: asStr(rq.explanation, 500) || 'Review this concept in the lesson summary.',
      misconception_note: asStr(rq.misconception_note, 260),
    };

    if (typeRaw === 'mcq_single' || typeRaw === 'diagram_based' || typeRaw === 'scenario' || typeRaw === 'practical_application') {
      const options = asStrArr(rq.options, 6, 220);
      if (options.length >= 2) {
        const ci = typeof rq.correct_index === 'number' && Number.isInteger(rq.correct_index) ? rq.correct_index : 0;
        q.options = options;
        q.correct_index = Math.max(0, Math.min(options.length - 1, ci));
      } else if (Array.isArray(rq.rubric_criteria) && rq.rubric_criteria.length > 0) {
        q.rubric_criteria = rq.rubric_criteria
          .filter((r): r is Record<string, unknown> => isObj(r))
          .map((r, ri) => ({
            id: asStr(r.id, 30) || `r${ri + 1}`,
            criterion: asStr(r.criterion, 160) || `Criterion ${ri + 1}`,
            keywords: asStrArr(r.keywords, 8, 50),
            weight: typeof r.weight === 'number' && r.weight > 0 ? r.weight : 1,
          }));
      } else {
        errors.push(`${qid} (${typeRaw}) needs options[] or rubric_criteria[].`);
        continue;
      }
    } else if (typeRaw === 'mcq_multi') {
      const options = asStrArr(rq.options, 6, 220);
      const idxs = Array.isArray(rq.correct_indices)
        ? [...new Set(rq.correct_indices.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < options.length))]
        : [];
      if (options.length < 2 || idxs.length === 0) {
        errors.push(`${qid} (mcq_multi) requires options[] and valid correct_indices[].`);
        continue;
      }
      q.options = options;
      q.correct_indices = idxs.sort((a, b) => a - b);
    } else if (typeRaw === 'true_false') {
      if (typeof rq.correct_boolean !== 'boolean') {
        errors.push(`${qid} (true_false) requires boolean correct_boolean.`);
        continue;
      }
      q.correct_boolean = rq.correct_boolean;
    } else if (typeRaw === 'fill_blank') {
      const tpl = asStr(rq.template_text, 600);
      const blanks = (Array.isArray(rq.blanks) ? rq.blanks : [])
        .filter((b): b is Record<string, unknown> => isObj(b))
        .map((b) => ({
          id: asStr(b.id, 30) || '',
          accepted_answers: asStrArr(b.accepted_answers, 8, 80),
          numeric_tolerance: typeof b.numeric_tolerance === 'number' && Number.isFinite(b.numeric_tolerance) ? b.numeric_tolerance : null,
        }))
        .filter((b) => b.id && b.accepted_answers.length > 0);
      if (!tpl || blanks.length === 0) {
        errors.push(`${qid} (fill_blank) requires template_text and blanks[].`);
        continue;
      }
      q.template_text = tpl;
      q.blanks = blanks;
    } else if (typeRaw === 'matching') {
      const pairs = (Array.isArray(rq.pairs) ? rq.pairs : [])
        .filter((p): p is Record<string, unknown> => isObj(p))
        .map((p, pi) => ({ id: asStr(p.id, 30) || `p${pi + 1}`, left: asStr(p.left, 140) || '', right: asStr(p.right, 140) || '' }))
        .filter((p) => p.left && p.right);
      if (pairs.length < 2) {
        errors.push(`${qid} (matching) requires at least 2 pairs.`);
        continue;
      }
      q.pairs = pairs;
    } else if (typeRaw === 'ordering') {
      const items = asStrArr(rq.items, 8, 180);
      const order = asStrArr(rq.correct_order, 8, 180);
      if (items.length < 2 || items.length !== order.length || [...items].sort().join('||') !== [...order].sort().join('||')) {
        errors.push(`${qid} (ordering) requires valid permutation between items[] and correct_order[].`);
        continue;
      }
      q.items = items;
      q.correct_order = order;
    } else if (typeRaw === 'problem_solving' || typeRaw === 'code_based') {
      const verFormula = asStr(rq.verification_formula, 200);
      const verVars: Record<string, number> = {};
      if (isObj(rq.verification_vars)) {
        for (const [k, v] of Object.entries(rq.verification_vars)) {
          if (typeof v === 'number' && Number.isFinite(v)) verVars[k] = v;
        }
      }
      let expectedNum = typeof rq.expected_numeric === 'number' && Number.isFinite(rq.expected_numeric) ? rq.expected_numeric : null;
      if (verFormula) {
        const compiled = compileNamedExpression(verFormula, Object.keys(verVars));
        if (!compiled) {
          errors.push(`${qid} (${typeRaw}) contains unsafe verification_formula: "${verFormula}".`);
          continue;
        }
        const computed = compiled(verVars);
        if (Number.isFinite(computed)) {
          expectedNum = Math.round(computed * 1000) / 1000;
          q.verification_formula = verFormula;
          q.verification_vars = verVars;
        }
      }
      const options = asStrArr(rq.options, 6, 200);
      const accepted = asStrArr(rq.accepted_answers, 8, 120);
      const expectedOut = asStr(rq.expected_output, 300);
      if (expectedNum === null && !expectedOut && accepted.length === 0 && options.length === 0) {
        errors.push(`${qid} (${typeRaw}) needs expected_numeric, expected_output, accepted_answers, or options.`);
        continue;
      }
      q.expected_numeric = expectedNum;
      q.numeric_tolerance = typeof rq.numeric_tolerance === 'number' && rq.numeric_tolerance >= 0 ? rq.numeric_tolerance : 0.05;
      q.expected_output = expectedOut;
      if (accepted.length) q.accepted_answers = accepted;
      if (options.length) {
        q.options = options;
        q.correct_index = typeof rq.correct_index === 'number' ? Math.max(0, Math.min(options.length - 1, rq.correct_index)) : 0;
      }
    } else if (typeRaw === 'short_answer' || typeRaw === 'descriptive') {
      const accepted = asStrArr(rq.accepted_answers, 8, 120);
      const refPts = asStrArr(rq.reference_points, 8, 180);
      const rubric = (Array.isArray(rq.rubric_criteria) ? rq.rubric_criteria : [])
        .filter((r): r is Record<string, unknown> => isObj(r))
        .map((r, ri) => ({
          id: asStr(r.id, 30) || `r${ri + 1}`,
          criterion: asStr(r.criterion, 160) || `Criterion ${ri + 1}`,
          keywords: asStrArr(r.keywords, 8, 50),
          weight: typeof r.weight === 'number' && r.weight > 0 ? r.weight : 1,
        }))
        .filter((r) => r.keywords.length > 0);
      if (accepted.length === 0 && rubric.length === 0 && refPts.length === 0) {
        errors.push(`${qid} (${typeRaw}) requires accepted_answers[], rubric_criteria[], or reference_points[].`);
        continue;
      }
      if (accepted.length) q.accepted_answers = accepted;
      if (refPts.length) q.reference_points = refPts;
      if (rubric.length) q.rubric_criteria = rubric;
    }

    questions.push(q);
    if (questions.length >= 12) break;
  }

  if (questions.length === 0) {
    return { ok: false, issues: errors.length ? errors : ['No valid questions remained after validation.'], result: null };
  }

  return {
    ok: errors.length === 0,
    issues: errors,
    result: {
      schema_version: '1.0',
      assessment_id: `asmt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      generation_mode: 'ai',
      mode: ctx.mode,
      topic,
      subject,
      title,
      title_i18n: asI18n(raw.title_i18n),
      language: ctx.language,
      student_level: ctx.studentLevel,
      time_limit_seconds: ctx.timeLimitSeconds,
      learning_objectives: objectives,
      questions,
      validation: { valid: errors.length === 0, errors, warnings, checked_rules },
      warnings,
    },
  };
}

export function buildAssessmentOfflineFallback(params: {
  topicText: string;
  studentLevel: StudentLevel;
  language: string;
  mode: AssessmentMode;
  timeLimitSeconds: number | null;
}): AssessmentResult {
  const topic = params.topicText.slice(0, 100) || 'Topic';
  const isTa = params.language === 'Tamil';
  return {
    schema_version: '1.0',
    assessment_id: `asmt_offline_${Date.now().toString(36)}`,
    generation_mode: 'offline_fallback',
    mode: params.mode,
    topic,
    subject: null,
    title: isTa ? `${topic} — சுய மதிப்பீடு (ஆஃப்லைன்)` : `${topic} — Offline Check-In`,
    title_i18n: { en: `${topic} — Offline Check-In`, ta: `${topic} — சுய மதிப்பீடு (ஆஃப்லைன்)` },
    language: params.language,
    student_level: params.studentLevel,
    time_limit_seconds: params.timeLimitSeconds,
    learning_objectives: [
      { id: 'OBJ_1', label: `Recall the core idea of ${topic}`, concept_tag: 'core_idea' },
      { id: 'OBJ_2', label: `Reflect on real-world application of ${topic}`, concept_tag: 'application' },
    ],
    questions: [
      {
        question_id: 'Q1',
        question_type: 'true_false',
        difficulty: params.studentLevel,
        objective_id: 'OBJ_1',
        concept_tag: 'core_idea',
        prompt: isTa
          ? `"${topic}" பாடத்தை விளக்கக் கற்றுக்கொள்வது மனப்பாடம் செய்வதை விட சிறந்தது.`
          : `Explaining "${topic}" in your own words helps confirm deeper understanding than memorizing.`,
        max_marks: 2,
        correct_boolean: true,
        hint: 'Think about active recall versus passive reading.',
        explanation: 'Active recall reveals gaps quickly and strengthens long-term memory.',
      },
      {
        question_id: 'Q2',
        question_type: 'short_answer',
        difficulty: params.studentLevel,
        objective_id: 'OBJ_2',
        concept_tag: 'application',
        prompt: isTa
          ? `"${topic}" பற்றி நீங்கள் புரிந்த ஒரு முக்கிய கருத்தை எழுதுங்கள்.`
          : `Write one sentence summarizing the main idea or real-world use of "${topic}".`,
        max_marks: 4,
        hint: 'Mention what it means and why it matters.',
        explanation: 'A complete summary connects the core concept with a practical example.',
        rubric_criteria: [
          { id: 'r1', criterion: 'Explains the main concept', keywords: [topic.split(' ')[0].toLowerCase(), 'because', 'helps', 'used', 'example'], weight: 1 },
        ],
        reference_points: [`Clearly define ${topic}`, 'Include an example or importance'],
      },
    ],
    validation: {
      valid: true,
      errors: [],
      warnings: ['Returned generic offline check-in because no AI provider was configured.'],
      checked_rules: ['question_type_allowlist', 'objective_mapping_check'],
    },
    warnings: ['AI provider not configured — using generic offline assessment template.'],
  };
}
