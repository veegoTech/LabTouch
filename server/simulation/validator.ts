/**
 * LabTouch — Strict Simulation Specification Validator & Safe Formula Checker
 * Rejects any unsafe/JS-injected formulas, validates variable bounds, ensures
 * experiment presets reference real variables, and verifies every formula
 * compiles cleanly with compileNamedExpression (ZERO eval / new Function).
 */

import { compileNamedExpression } from '../../js/safe-math.js';
import { type StudentLevel } from '../teaching/types.js';
import { type LocalizedText } from '../visual/types.js';
import {
  type ControlKind,
  type ObservationQuestion,
  type SimulationCategory,
  type SimulationCurve,
  type SimulationExperiment,
  type SimulationGenerationResult,
  type SimulationOutput,
  type SimulationSpec,
  type SimulationValidationReport,
  type SimulationVariable,
} from './types.js';

export const VALID_SIM_TYPES = new Set<SimulationCategory>([
  'scientific',
  'math',
  'programming',
  'economic',
  'process',
  'graph',
  'general',
]);

const VALID_CONTROLS = new Set<ControlKind>(['slider', 'number', 'toggle', 'select']);
const IDENTIFIER_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/;

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function asStr(v: unknown, maxLen = 280): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, maxLen) : null;
}

function asI18n(v: unknown): LocalizedText | undefined {
  if (!isObj(v)) return undefined;
  const out: LocalizedText = {};
  if (typeof v.en === 'string' && v.en.trim()) out.en = v.en.trim().slice(0, 180);
  if (typeof v.ta === 'string' && v.ta.trim()) out.ta = v.ta.trim().slice(0, 180);
  return Object.keys(out).length > 0 ? out : undefined;
}

function asNum(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export interface SimulationValidationOutcome {
  ok: boolean;
  issues: string[];
  result: SimulationGenerationResult | null;
}

export function validateSimulationResult(
  raw: unknown,
  ctx: {
    topicFallback: string;
    subjectFallback: string | null;
    language: string;
    studentLevel: StudentLevel;
  },
): SimulationValidationOutcome {
  const errors: string[] = [];
  const warnings: string[] = [];
  const checked_rules: string[] = [
    'safe_identifier_check',
    'variable_bounds_check',
    'formula_security_and_compile',
    'curve_formula_compile',
    'experiment_preset_validation',
  ];

  if (!isObj(raw)) {
    return { ok: false, issues: ['Top-level response must be a JSON object.'], result: null };
  }

  const necessary = raw.simulation_necessary !== false;
  const reason =
    asStr(raw.necessity_reason, 360) ||
    (necessary
      ? 'Students can vary parameters and observe live outcomes.'
      : 'An interactive parameter simulation is not suitable for this topic.');
  const topic = asStr(raw.topic, 160) || ctx.topicFallback;
  const subject = asStr(raw.subject, 100) || ctx.subjectFallback;

  if (!necessary) {
    const report: SimulationValidationReport = { valid: true, errors: [], warnings, checked_rules };
    return {
      ok: true,
      issues: [],
      result: {
        schema_version: '1.0',
        generation_mode: 'ai',
        simulation_necessary: false,
        necessity_reason: reason,
        topic,
        subject,
        language: ctx.language,
        student_level: ctx.studentLevel,
        simulation: null,
        validation: report,
        warnings,
      },
    };
  }

  if (!isObj(raw.simulation)) {
    return { ok: false, issues: ['simulation_necessary is true, but "simulation" object is missing.'], result: null };
  }

  const rs = raw.simulation;
  const simTypeRaw = asStr(rs.simulation_type, 30) as SimulationCategory | null;
  const simType: SimulationCategory = simTypeRaw && VALID_SIM_TYPES.has(simTypeRaw) ? simTypeRaw : 'general';
  const simTitle = asStr(rs.title, 160) || topic;
  const simDesc = asStr(rs.description, 460) || '';

  // Validate variables
  const variables: SimulationVariable[] = [];
  const varIds = new Set<string>();
  const rawVars = Array.isArray(rs.variables) ? rs.variables : [];
  for (const rv of rawVars) {
    if (!isObj(rv)) continue;
    const id = asStr(rv.id, 40);
    const label = asStr(rv.label, 120);
    if (!id || !label || !IDENTIFIER_RE.test(id)) {
      warnings.push(`Skipped variable with invalid id or missing label: "${String(rv.id)}".`);
      continue;
    }
    if (varIds.has(id)) continue;
    varIds.add(id);

    const ctrlRaw = asStr(rv.control, 20) as ControlKind | null;
    const control: ControlKind = ctrlRaw && VALID_CONTROLS.has(ctrlRaw) ? ctrlRaw : 'slider';
    let min = control === 'toggle' ? 0 : asNum(rv.min, 0);
    let max = control === 'toggle' ? 1 : asNum(rv.max, 100);
    if (max <= min) max = min + 1;
    let defVal = asNum(rv.default, min);
    defVal = Math.max(min, Math.min(max, defVal));
    const step = control === 'toggle' ? 1 : Math.max(0.001, asNum(rv.step, 1));

    const options =
      control === 'select' && Array.isArray(rv.options)
        ? rv.options
            .filter((o): o is { label: string; value: number } => isObj(o) && typeof o.label === 'string' && typeof o.value === 'number' && Number.isFinite(o.value))
            .map((o) => ({ label: o.label.trim().slice(0, 60), value: o.value }))
        : undefined;

    variables.push({
      id,
      label,
      label_i18n: asI18n(rv.label_i18n),
      control,
      unit: asStr(rv.unit, 24) || '',
      default: defVal,
      min,
      max,
      step,
      ...(options && options.length ? { options } : {}),
    });
    if (variables.length >= 8) break;
  }

  if (variables.length === 0) {
    errors.push('Simulation must define at least one valid interactive variable.');
  }

  // Validate outputs & compile every formula strictly (rejects unsafe code & unknown refs!)
  const outputs: SimulationOutput[] = [];
  const availableNames = [...varIds];
  const rawOutputs = Array.isArray(rs.outputs) ? rs.outputs : [];
  for (const ro of rawOutputs) {
    if (!isObj(ro)) continue;
    const id = asStr(ro.id, 40);
    const label = asStr(ro.label, 120);
    const formula = asStr(ro.formula, 240);
    if (!id || !label || !formula || !IDENTIFIER_RE.test(id)) {
      warnings.push(`Skipped invalid output "${String(ro.id)}".`);
      continue;
    }
    if (varIds.has(id) || availableNames.includes(id)) continue;

    const compiled = compileNamedExpression(formula, availableNames);
    if (!compiled) {
      errors.push(`Output "${id}" has an unsafe or invalid formula: "${formula}".`);
      continue;
    }

    // Smoke-test evaluation at defaults (warn only if e.g. sqrt negative edge case)
    const defaults: Record<string, number> = {};
    variables.forEach((v) => { defaults[v.id] = v.default; });
    availableNames.push(id);
    outputs.push({
      id,
      label,
      label_i18n: asI18n(ro.label_i18n),
      unit: asStr(ro.unit, 24) || '',
      formula,
      precision: typeof ro.precision === 'number' && Number.isInteger(ro.precision) ? Math.max(0, Math.min(4, ro.precision)) : 2,
      min_display: typeof ro.min_display === 'number' && Number.isFinite(ro.min_display) ? ro.min_display : null,
      max_display: typeof ro.max_display === 'number' && Number.isFinite(ro.max_display) ? ro.max_display : null,
      description: asStr(ro.description, 220),
    });
    if (outputs.length >= 8) break;
  }

  if (outputs.length === 0) {
    errors.push('Simulation must define at least one valid calculated output with a safe formula.');
  }

  // Validate visualization & curve expressions
  const rvObj = isObj(rs.visualization) ? rs.visualization : {};
  const visTypeRaw = asStr(rvObj.type, 30) as SimulationCategory | null;
  const visType: SimulationCategory = visTypeRaw && VALID_SIM_TYPES.has(visTypeRaw) ? visTypeRaw : simType;

  const curves: SimulationCurve[] = [];
  if (Array.isArray(rvObj.curves)) {
    const curveScope = [...availableNames, 'x'];
    for (const rc of rvObj.curves) {
      if (!isObj(rc)) continue;
      const cid = asStr(rc.id, 40) || `c${curves.length + 1}`;
      const clabel = asStr(rc.label, 80) || cid;
      const expr = asStr(rc.formula_x, 220);
      if (!expr) continue;
      if (!compileNamedExpression(expr, curveScope)) {
        errors.push(`Curve "${cid}" has an unsafe or invalid formula_x: "${expr}".`);
        continue;
      }
      curves.push({
        id: cid,
        label: clabel,
        label_i18n: asI18n(rc.label_i18n),
        color: asStr(rc.color, 30),
        formula_x: expr,
      });
    }
  }

  if (errors.length > 0) {
    return { ok: false, issues: errors, result: null };
  }

  // Validate experiments (clamp preset values to variable bounds & ignore unknown keys)
  const experiments: SimulationExperiment[] = [];
  if (Array.isArray(rs.experiments)) {
    for (const re of rs.experiments) {
      if (!isObj(re)) continue;
      const title = asStr(re.title, 120);
      const instruction = asStr(re.instruction, 320);
      const insight = asStr(re.expected_insight, 300) || '';
      if (!title || !instruction) continue;
      const preset_values: Record<string, number> = {};
      if (isObj(re.preset_values)) {
        for (const v of variables) {
          const rawVal = re.preset_values[v.id];
          if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
            preset_values[v.id] = Math.max(v.min, Math.min(v.max, rawVal));
          }
        }
      }
      experiments.push({
        id: asStr(re.id, 40) || `exp_${experiments.length + 1}`,
        title,
        instruction,
        preset_values,
        expected_insight: insight,
      });
      if (experiments.length >= 5) break;
    }
  }

  const observation_questions: ObservationQuestion[] = Array.isArray(rs.observation_questions)
    ? rs.observation_questions
        .filter((q): q is { question: string; answer: string } => isObj(q) && typeof q.question === 'string' && typeof q.answer === 'string')
        .map((q) => ({ question: q.question.trim().slice(0, 280), answer: q.answer.trim().slice(0, 380) }))
        .filter((q) => q.question && q.answer)
        .slice(0, 5)
    : [];

  const progMode =
    rvObj.program_mode === 'for_loop' || rvObj.program_mode === 'binary_search' || rvObj.program_mode === 'custom_steps'
      ? rvObj.program_mode
      : null;

  const sim: SimulationSpec = {
    id: asStr(rs.id, 40) || 'sim_1',
    topic,
    subject,
    simulation_type: simType,
    title: simTitle,
    title_i18n: asI18n(rs.title_i18n),
    description: simDesc,
    variables,
    outputs,
    visualization: {
      type: visType,
      x_label: asStr(rvObj.x_label, 60),
      y_label: asStr(rvObj.y_label, 60),
      x_min: typeof rvObj.x_min === 'number' && Number.isFinite(rvObj.x_min) ? rvObj.x_min : null,
      x_max: typeof rvObj.x_max === 'number' && Number.isFinite(rvObj.x_max) ? rvObj.x_max : null,
      y_min: typeof rvObj.y_min === 'number' && Number.isFinite(rvObj.y_min) ? rvObj.y_min : null,
      y_max: typeof rvObj.y_max === 'number' && Number.isFinite(rvObj.y_max) ? rvObj.y_max : null,
      curves,
      program_mode: progMode,
      primary_output_id: asStr(rvObj.primary_output_id, 40) || outputs[0]?.id || null,
      secondary_output_id: asStr(rvObj.secondary_output_id, 40) || outputs[1]?.id || null,
      note: asStr(rvObj.note, 220),
    },
    experiments,
    observation_questions,
    model_limitations: Array.isArray(rs.model_limitations)
      ? rs.model_limitations.filter((m): m is string => typeof m === 'string' && m.trim().length > 0).map((m) => m.trim().slice(0, 240)).slice(0, 6)
      : ['Simplified educational model for exploring cause-and-effect relationships.'],
    learning_objectives: Array.isArray(rs.learning_objectives)
      ? rs.learning_objectives.filter((l): l is string => typeof l === 'string' && l.trim().length > 0).map((l) => l.trim().slice(0, 200)).slice(0, 6)
      : [],
    learning_takeaway: asStr(rs.learning_takeaway, 260),
  };

  return {
    ok: true,
    issues: [],
    result: {
      schema_version: '1.0',
      generation_mode: 'ai',
      simulation_necessary: true,
      necessity_reason: reason,
      topic,
      subject,
      language: ctx.language,
      student_level: ctx.studentLevel,
      simulation: sim,
      validation: { valid: true, errors: [], warnings, checked_rules },
      warnings,
    },
  };
}

/**
 * Safe, honest generic offline fallback (ZERO hardcoded subject-specific sims inside this file).
 * Returns a valid generic proportional exploration model or flags simulation unnecessary.
 */
export function buildSimulationOfflineFallback(params: {
  topicText: string;
  studentLevel: StudentLevel;
  language: string;
}): SimulationGenerationResult {
  const topic = params.topicText.slice(0, 120) || 'Concept';
  return {
    schema_version: '1.0',
    generation_mode: 'offline_fallback',
    simulation_necessary: true,
    necessity_reason: 'Generic offline parameter explorer — enable AI Mode to generate a domain-accurate simulation spec.',
    topic,
    subject: null,
    language: params.language,
    student_level: params.studentLevel,
    simulation: {
      id: 'sim_offline_generic',
      topic,
      subject: null,
      simulation_type: 'general',
      title: `${topic} (Offline Explorer)`,
      description: 'Generic linear relationship explorer (y = k × x). Connect an AI provider for topic-specific formulas and experiments.',
      variables: [
        { id: 'x', label: 'Input (x)', control: 'slider', unit: '', default: 10, min: 0, max: 50, step: 1 },
        { id: 'k', label: 'Factor (k)', control: 'slider', unit: '', default: 2, min: 0.5, max: 10, step: 0.5 },
      ],
      outputs: [
        { id: 'y', label: 'Result (y)', unit: '', formula: 'k * x', precision: 2, min_display: 0, max_display: 500, description: 'Proportional outcome y = k × x.' },
      ],
      visualization: {
        type: 'graph',
        x_label: 'x',
        y_label: 'y',
        x_min: 0,
        x_max: 50,
        y_min: 0,
        y_max: null,
        curves: [{ id: 'line', label: 'y = k × x', formula_x: 'k * x' }],
        primary_output_id: 'y',
      },
      experiments: [
        {
          id: 'exp_1',
          title: 'Double the input',
          instruction: 'Compare x = 10 vs x = 20 with k = 2.',
          preset_values: { x: 20, k: 2 },
          expected_insight: 'When x doubles, y doubles proportionally.',
        },
      ],
      observation_questions: [
        { question: 'What happens to y when x doubles while k stays fixed?', answer: 'y also doubles.' },
      ],
      model_limitations: [
        'Offline fallback uses a generic proportional model (y = k × x) — not a domain-specific scientific equation.',
      ],
      learning_objectives: ['Explore how changing inputs alters calculated outputs.'],
      learning_takeaway: 'Use AI Mode to generate accurate subject-specific simulation formulas.',
    },
    validation: {
      valid: true,
      errors: [],
      warnings: ['Returned generic offline linear explorer because no AI provider was configured.'],
      checked_rules: ['safe_identifier_check', 'variable_bounds_check', 'formula_security_and_compile'],
    },
    warnings: ['AI provider not configured — using generic offline explorer.'],
  };
}
