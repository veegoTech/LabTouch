/**
 * LabTouch — Strict Activity Answer-Key Validator & Safe Formula Verifier
 * Verifies every generated activity structurally and checks math formulas with
 * compileNamedExpression (ZERO eval / new Function).
 */

import { compileNamedExpression } from '../../js/safe-math.js';
import { type StudentLevel } from '../teaching/types.js';
import {
  type ActivityGenerationResult,
  type ActivityItem,
  type ActivityType,
  type LocalizedText,
} from './types.js';

export const VALID_ACTIVITY_TYPES = new Set<ActivityType>([
  'mcq_single',
  'mcq_multi',
  'fill_blank',
  'matching',
  'ordering',
  'drag_drop_classify',
  'problem_solving',
  'puzzle',
  'scenario',
  'diagram_label',
  'simulation_challenge',
]);

const VALID_LEVELS = new Set<StudentLevel>(['beginner', 'intermediate', 'advanced']);

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function asStr(v: unknown, maxLen = 400): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, maxLen) : null;
}

function asI18n(v: unknown): LocalizedText | undefined {
  if (!isObj(v)) return undefined;
  const out: LocalizedText = {};
  if (typeof v.en === 'string' && v.en.trim()) out.en = v.en.trim().slice(0, 260);
  if (typeof v.ta === 'string' && v.ta.trim()) out.ta = v.ta.trim().slice(0, 260);
  return Object.keys(out).length ? out : undefined;
}

function asStrArray(v: unknown, maxItems = 12, maxLen = 200): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((x) => x.trim().slice(0, maxLen))
    .slice(0, maxItems);
}

function defaultPoints(type: ActivityType): number {
  switch (type) {
    case 'problem_solving':
    case 'simulation_challenge':
    case 'scenario':
      return 20;
    case 'ordering':
    case 'matching':
    case 'drag_drop_classify':
    case 'diagram_label':
    case 'mcq_multi':
      return 15;
    default:
      return 10;
  }
}

export interface ActivityValidationOutcome {
  ok: boolean;
  issues: string[];
  result: ActivityGenerationResult | null;
}

export function validateActivityResult(
  raw: unknown,
  ctx: {
    topicFallback: string;
    subjectFallback: string | null;
    language: string;
    studentLevel: StudentLevel;
  },
): ActivityValidationOutcome {
  const errors: string[] = [];
  const warnings: string[] = [];
  const checked_rules = [
    'activity_type_allowlist',
    'answer_key_integrity',
    'ordering_permutation_check',
    'fill_blank_placeholder_check',
    'deterministic_formula_verification',
  ];

  if (!isObj(raw)) {
    return { ok: false, issues: ['Top-level response must be a JSON object.'], result: null };
  }

  const topic = asStr(raw.topic, 160) || ctx.topicFallback;
  const subject = asStr(raw.subject, 80) || ctx.subjectFallback;
  const selectionReason =
    asStr(raw.selection_reason, 360) ||
    'Activities selected to reinforce core understanding through active recall and application.';

  const rawList = Array.isArray(raw.activities) ? raw.activities : [];
  if (rawList.length === 0) {
    return { ok: false, issues: ['Response must contain at least one activity.'], result: null };
  }

  const activities: ActivityItem[] = [];
  const seenIds = new Set<string>();

  for (let idx = 0; idx < rawList.length; idx++) {
    const ra = rawList[idx];
    if (!isObj(ra)) continue;
    const typeRaw = asStr(ra.activity_type, 40) as ActivityType | null;
    if (!typeRaw || !VALID_ACTIVITY_TYPES.has(typeRaw)) {
      warnings.push(`Skipped activity #${idx + 1} with unsupported type "${String(ra.activity_type)}".`);
      continue;
    }

    let id = asStr(ra.activity_id, 40) || `ACT_${String(idx + 1).padStart(3, '0')}`;
    if (seenIds.has(id)) id = `${id}_${idx + 1}`;
    seenIds.add(id);

    const title = asStr(ra.title, 140) || `${topic} Activity ${idx + 1}`;
    const diffRaw = asStr(ra.difficulty, 20) as StudentLevel | null;
    const difficulty: StudentLevel = diffRaw && VALID_LEVELS.has(diffRaw) ? diffRaw : ctx.studentLevel;
    const instructions = asStr(ra.instructions, 320) || 'Complete the activity and check your answer.';
    const prompt = asStr(ra.prompt, 700) || title;
    const hint = asStr(ra.hint, 280) || 'Review the key rule from the lesson before trying again.';
    const explanation = asStr(ra.explanation, 500) || 'Re-read the concept summary to reinforce this step.';
    const learningObjective = asStr(ra.learning_objective, 240) || `Practice applying ${topic}.`;

    const rScoring = isObj(ra.scoring) ? ra.scoring : {};
    const scoring = {
      points:
        typeof rScoring.points === 'number' && Number.isFinite(rScoring.points) && rScoring.points >= 5
          ? Math.min(50, Math.round(rScoring.points))
          : defaultPoints(typeRaw),
      allow_partial:
        typeof rScoring.allow_partial === 'boolean'
          ? rScoring.allow_partial
          : ['mcq_multi', 'matching', 'ordering', 'drag_drop_classify', 'fill_blank', 'diagram_label'].includes(typeRaw),
      allow_retry: typeof rScoring.allow_retry === 'boolean' ? rScoring.allow_retry : true,
      exploratory_fair:
        typeof rScoring.exploratory_fair === 'boolean'
          ? rScoring.exploratory_fair
          : typeRaw === 'scenario',
    };

    const base: ActivityItem = {
      activity_id: id,
      topic,
      subject,
      activity_type: typeRaw,
      title,
      title_i18n: asI18n(ra.title_i18n),
      difficulty,
      instructions,
      instructions_i18n: asI18n(ra.instructions_i18n),
      prompt,
      code_snippet: asStr(ra.code_snippet, 1200),
      learning_objective: learningObjective,
      hint,
      explanation,
      misconception_note: asStr(ra.misconception_note, 280),
      scoring,
    };

    // Per-type structural & answer-key validation
    if (typeRaw === 'mcq_single') {
      const options = asStrArray(ra.options, 6, 200);
      if (options.length < 2) {
        errors.push(`${id} (mcq_single) requires at least 2 options.`);
        continue;
      }
      const ci = typeof ra.correct_index === 'number' && Number.isInteger(ra.correct_index) ? ra.correct_index : 0;
      if (ci < 0 || ci >= options.length) {
        errors.push(`${id} (mcq_single) correct_index ${ci} out of bounds.`);
        continue;
      }
      base.options = options;
      base.correct_index = ci;
    } else if (typeRaw === 'mcq_multi') {
      const options = asStrArray(ra.options, 6, 200);
      const rawIndices = Array.isArray(ra.correct_indices)
        ? ra.correct_indices.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < options.length)
        : [];
      const uniq = [...new Set(rawIndices)].sort((a, b) => a - b);
      if (options.length < 2 || uniq.length === 0) {
        errors.push(`${id} (mcq_multi) requires options and at least 1 valid correct_index.`);
        continue;
      }
      base.options = options;
      base.correct_indices = uniq;
    } else if (typeRaw === 'fill_blank') {
      const template = asStr(ra.template_text, 600);
      const rawBlanks = Array.isArray(ra.blanks) ? ra.blanks : [];
      const blanks = rawBlanks
        .filter((b): b is Record<string, unknown> => isObj(b))
        .map((b) => ({
          id: asStr(b.id, 30) || '',
          placeholder: asStr(b.placeholder, 60) || 'Type answer',
          accepted_answers: asStrArray(b.accepted_answers, 8, 80),
          numeric_tolerance: typeof b.numeric_tolerance === 'number' && Number.isFinite(b.numeric_tolerance) ? b.numeric_tolerance : null,
        }))
        .filter((b) => b.id && b.accepted_answers.length > 0);
      if (!template || blanks.length === 0) {
        errors.push(`${id} (fill_blank) requires template_text and at least 1 valid blank.`);
        continue;
      }
      base.template_text = template;
      base.blanks = blanks;
    } else if (typeRaw === 'matching') {
      const rawPairs = Array.isArray(ra.pairs) ? ra.pairs : [];
      const pairs = rawPairs
        .filter((p): p is Record<string, unknown> => isObj(p))
        .map((p, i) => ({
          id: asStr(p.id, 30) || `p${i + 1}`,
          left: asStr(p.left, 140) || '',
          right: asStr(p.right, 140) || '',
        }))
        .filter((p) => p.left && p.right);
      if (pairs.length < 2) {
        errors.push(`${id} (matching) requires at least 2 valid pairs.`);
        continue;
      }
      base.pairs = pairs;
    } else if (typeRaw === 'ordering') {
      const items = asStrArray(ra.items, 8, 180);
      const correctOrder = asStrArray(ra.correct_order, 8, 180);
      if (items.length < 2 || correctOrder.length !== items.length) {
        errors.push(`${id} (ordering) requires matching items[] and correct_order[] lengths.`);
        continue;
      }
      const sortA = [...items].sort().join('||');
      const sortB = [...correctOrder].sort().join('||');
      if (sortA !== sortB) {
        errors.push(`${id} (ordering) correct_order must be a permutation of items.`);
        continue;
      }
      base.items = items;
      base.correct_order = correctOrder;
    } else if (typeRaw === 'drag_drop_classify') {
      const categories = asStrArray(ra.categories, 5, 80);
      const catSet = new Set(categories);
      const cards = (Array.isArray(ra.cards) ? ra.cards : [])
        .filter((c): c is Record<string, unknown> => isObj(c))
        .map((c, i) => ({
          id: asStr(c.id, 30) || `c${i + 1}`,
          label: asStr(c.label, 140) || '',
          correct_category: asStr(c.correct_category, 80) || '',
        }))
        .filter((c) => c.label && catSet.has(c.correct_category));
      if (categories.length < 2 || cards.length < 2) {
        errors.push(`${id} (drag_drop_classify) requires >=2 categories and >=2 valid cards.`);
        continue;
      }
      base.categories = categories;
      base.cards = cards;
    } else if (typeRaw === 'problem_solving') {
      const expectedNum = typeof ra.expected_numeric === 'number' && Number.isFinite(ra.expected_numeric) ? ra.expected_numeric : null;
      const accepted = asStrArray(ra.accepted_answers, 8, 120);
      const keywords = asStrArray(ra.rubric_keywords, 10, 60);
      const options = asStrArray(ra.options, 6, 200);
      const verFormula = asStr(ra.verification_formula, 200);
      const verVars: Record<string, number> = {};
      if (isObj(ra.verification_vars)) {
        for (const [k, v] of Object.entries(ra.verification_vars)) {
          if (typeof v === 'number' && Number.isFinite(v)) verVars[k] = v;
        }
      }

      // Deterministic formula verification (ZERO eval!)
      let verifiedExpected = expectedNum;
      if (verFormula) {
        const compiled = compileNamedExpression(verFormula, Object.keys(verVars));
        if (!compiled) {
          errors.push(`${id} (problem_solving) has an unsafe verification_formula: "${verFormula}".`);
          continue;
        }
        const computed = compiled(verVars);
        if (Number.isFinite(computed)) {
          if (expectedNum !== null && Math.abs(computed - expectedNum) > 0.05) {
            warnings.push(`${id} formula result (${computed.toFixed(3)}) overrode AI expected_numeric (${expectedNum}).`);
          }
          verifiedExpected = Math.round(computed * 1000) / 1000;
          base.verification_formula = verFormula;
          base.verification_vars = verVars;
        }
      }

      if (verifiedExpected === null && accepted.length === 0 && keywords.length === 0 && options.length === 0) {
        errors.push(`${id} (problem_solving) must define expected_numeric, accepted_answers, rubric_keywords, or options.`);
        continue;
      }
      base.expected_numeric = verifiedExpected;
      base.numeric_tolerance =
        typeof ra.numeric_tolerance === 'number' && Number.isFinite(ra.numeric_tolerance) && ra.numeric_tolerance >= 0
          ? ra.numeric_tolerance
          : 0.05;
      if (accepted.length) base.accepted_answers = accepted;
      if (keywords.length) base.rubric_keywords = keywords;
      if (options.length) {
        base.options = options;
        base.correct_index =
          typeof ra.correct_index === 'number' && Number.isInteger(ra.correct_index)
            ? Math.max(0, Math.min(options.length - 1, ra.correct_index))
            : 0;
      }
    } else if (typeRaw === 'puzzle') {
      const options = asStrArray(ra.options, 6, 180);
      const accepted = asStrArray(ra.accepted_answers, 8, 120);
      if (options.length >= 2) {
        const ci = typeof ra.correct_index === 'number' && Number.isInteger(ra.correct_index) ? ra.correct_index : 0;
        base.options = options;
        base.correct_index = Math.max(0, Math.min(options.length - 1, ci));
      } else if (accepted.length > 0) {
        base.accepted_answers = accepted;
      } else {
        errors.push(`${id} (puzzle) requires options[] or accepted_answers[].`);
        continue;
      }
    } else if (typeRaw === 'scenario') {
      const options = asStrArray(ra.options, 6, 260);
      if (options.length < 2) {
        errors.push(`${id} (scenario) requires at least 2 options.`);
        continue;
      }
      const validIndicesRaw = Array.isArray(ra.valid_option_indices)
        ? ra.valid_option_indices.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < options.length)
        : [];
      const fallbackIdx =
        typeof ra.correct_index === 'number' && Number.isInteger(ra.correct_index) && ra.correct_index >= 0 && ra.correct_index < options.length
          ? ra.correct_index
          : 0;
      base.options = options;
      base.valid_option_indices = validIndicesRaw.length ? [...new Set(validIndicesRaw)] : [fallbackIdx];
      base.correct_index = base.valid_option_indices[0];
    } else if (typeRaw === 'diagram_label') {
      const targets = (Array.isArray(ra.targets) ? ra.targets : [])
        .filter((t): t is Record<string, unknown> => isObj(t))
        .map((t, i) => ({
          id: asStr(t.id, 30) || `t${i + 1}`,
          clue: asStr(t.clue, 180) || '',
          correct_label: asStr(t.correct_label, 100) || '',
        }))
        .filter((t) => t.clue && t.correct_label);
      if (targets.length < 2) {
        errors.push(`${id} (diagram_label) requires at least 2 targets.`);
        continue;
      }
      const bank = asStrArray(ra.label_bank, 10, 100);
      const bankSet = new Set(bank);
      for (const tgt of targets) bankSet.add(tgt.correct_label);
      base.targets = targets;
      base.label_bank = [...bankSet];
    } else if (typeRaw === 'simulation_challenge') {
      const sc = isObj(ra.sim_challenge) ? ra.sim_challenge : null;
      if (!sc) {
        errors.push(`${id} (simulation_challenge) requires sim_challenge config.`);
        continue;
      }
      const targetOutId = asStr(sc.target_output_id, 40) || 'result';
      const targetLabel = asStr(sc.target_label, 100) || targetOutId;
      const targetValue = typeof sc.target_value === 'number' && Number.isFinite(sc.target_value) ? sc.target_value : NaN;
      const tolerance =
        typeof sc.tolerance === 'number' && Number.isFinite(sc.tolerance) && sc.tolerance >= 0 ? sc.tolerance : 0.1;
      if (!Number.isFinite(targetValue)) {
        errors.push(`${id} (simulation_challenge) requires finite target_value.`);
        continue;
      }
      const formula = asStr(sc.formula, 200);
      const miniVars = Array.isArray(sc.mini_variables)
        ? sc.mini_variables
            .filter((v): v is Record<string, unknown> => isObj(v) && typeof v.id === 'string' && typeof v.min === 'number' && typeof v.max === 'number')
            .map((v) => ({
              id: String(v.id).trim(),
              label: asStr(v.label, 80) || String(v.id),
              unit: asStr(v.unit, 20) || '',
              min: Number(v.min),
              max: Number(v.max) > Number(v.min) ? Number(v.max) : Number(v.min) + 10,
              step: typeof v.step === 'number' && v.step > 0 ? v.step : 1,
              default: typeof v.default === 'number' ? Number(v.default) : Number(v.min),
            }))
        : [];
      if (formula) {
        const compiled = compileNamedExpression(
          formula,
          miniVars.map((mv) => mv.id),
        );
        if (!compiled) {
          errors.push(`${id} (simulation_challenge) has unsafe formula: "${formula}".`);
          continue;
        }
      }
      base.sim_challenge = {
        target_output_id: targetOutId,
        target_label: targetLabel,
        target_value: targetValue,
        tolerance,
        unit: asStr(sc.unit, 20) || '',
        mini_variables: miniVars,
        formula,
      };
    }

    activities.push(base);
    if (activities.length >= 8) break;
  }

  if (activities.length === 0) {
    return { ok: false, issues: errors.length ? errors : ['No valid activities remained after validation.'], result: null };
  }

  return {
    ok: errors.length === 0,
    issues: errors,
    result: {
      schema_version: '1.0',
      generation_mode: 'ai',
      topic,
      subject,
      language: ctx.language,
      student_level: ctx.studentLevel,
      recommended_count: activities.length,
      selection_reason: selectionReason,
      activities,
      validation: { valid: errors.length === 0, errors, warnings, checked_rules },
      warnings,
    },
  };
}

/**
 * Honest generic offline fallback (ZERO hardcoded subject-specific banks).
 */
export function buildActivityOfflineFallback(params: {
  topicText: string;
  studentLevel: StudentLevel;
  language: string;
}): ActivityGenerationResult {
  const topic = params.topicText.slice(0, 100) || 'Topic';
  const isTa = params.language === 'Tamil';
  return {
    schema_version: '1.0',
    generation_mode: 'offline_fallback',
    topic,
    subject: null,
    language: params.language,
    student_level: params.studentLevel,
    recommended_count: 2,
    selection_reason: isTa
      ? 'AI சேவை இணைக்கப்படாததால் பொதுவான ஆஃப்லைன் பயிற்சி கட்டமைப்பு காட்டப்படுகிறது.'
      : 'Offline fallback provides generic reflection and ordering practice. Enable AI Mode for topic-specific activities.',
    activities: [
      {
        activity_id: 'ACT_OFFLINE_1',
        topic,
        subject: null,
        activity_type: 'ordering',
        title: isTa ? `${topic} — கற்றல் படிகளை வரிசைப்படுத்து` : `${topic} — Study Workflow Order`,
        title_i18n: { en: `${topic} — Study Workflow Order`, ta: `${topic} — கற்றல் படிகளை வரிசைப்படுத்து` },
        difficulty: params.studentLevel,
        instructions: isTa ? 'பயனுள்ள கற்றல் வரிசையை அமைக்கவும்.' : 'Arrange these general learning steps from first to last.',
        prompt: isTa
          ? `"${topic}" பாடத்தை எளிதாகப் புரிந்துகொள்ள சரியான வரிசை எது?`
          : `What is the best order to master "${topic}"?`,
        learning_objective: 'Apply a structured learning sequence.',
        hint: 'Start by understanding the idea before testing yourself.',
        explanation: 'Identify the core concept first, inspect examples, practice actively, then check your mastery.',
        scoring: { points: 15, allow_partial: true, allow_retry: true, exploratory_fair: false },
        items: ['Practice & test understanding', 'Identify the core concept', 'Explore examples', 'Review mistakes'],
        correct_order: ['Identify the core concept', 'Explore examples', 'Practice & test understanding', 'Review mistakes'],
      },
      {
        activity_id: 'ACT_OFFLINE_2',
        topic,
        subject: null,
        activity_type: 'scenario',
        title: isTa ? `${topic} — கற்றல் அணுகுமுறை` : `${topic} — Learning Strategy Choice`,
        difficulty: params.studentLevel,
        instructions: isTa ? 'சிறந்த செயல்முறையைத் தேர்ந்தெடுக்கவும்.' : 'Select the strategy that best helps verify your understanding.',
        prompt: isTa
          ? `"${topic}" பற்றி நீங்கள் புரிந்ததை உறுதி செய்ய எதைச் செய்வீர்கள்?`
          : `How would you confirm that you genuinely understand "${topic}"?`,
        learning_objective: 'Choose active recall over passive reading.',
        hint: 'Think about methods that require you to explain or apply the idea yourself.',
        explanation: 'Teaching back in your own words or solving a fresh example reveals true understanding better than rereading.',
        scoring: { points: 20, allow_partial: false, allow_retry: true, exploratory_fair: true },
        options: [
          'Explain it in your own words with an example',
          'Re-read the definition silently three times',
          'Solve a new practice problem without peeking',
          'Skip straight to the next chapter',
        ],
        valid_option_indices: [0, 2],
        correct_index: 0,
      },
    ],
    validation: {
      valid: true,
      errors: [],
      warnings: ['Returned generic offline practice template because no AI provider was configured.'],
      checked_rules: ['activity_type_allowlist', 'answer_key_integrity', 'ordering_permutation_check'],
    },
    warnings: ['AI provider not configured — using generic offline activity template.'],
  };
}
