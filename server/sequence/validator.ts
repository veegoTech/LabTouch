/**
 * LabTouch — Learning Sequence Validator & Honest Offline Fallback
 * Enforces sequential numbering, safe transition durations, valid highlighted
 * visual component IDs, and clean state objects.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type StudentLevel } from '../teaching/types.js';
import { type LocalizedText, type VisualSpec } from '../visual/types.js';
import {
  type AnimationConfig,
  type LearningSequenceResult,
  type SequenceStep,
  type TransitionEffect,
} from './types.js';

const VALID_EFFECTS = new Set<TransitionEffect>(['fade', 'slide', 'pulse', 'highlight', 'step', 'none']);

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function asStr(v: unknown, maxLen = 600): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, maxLen) : null;
}

function asI18n(v: unknown): LocalizedText | undefined {
  if (!isObj(v)) return undefined;
  const out: LocalizedText = {};
  if (typeof v.en === 'string' && v.en.trim()) out.en = v.en.trim().slice(0, 600);
  if (typeof v.ta === 'string' && v.ta.trim()) out.ta = v.ta.trim().slice(0, 600);
  return Object.keys(out).length > 0 ? out : undefined;
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.round(Math.max(min, Math.min(max, v)));
}

function buildAnimationConfig(usesVisualSync: boolean, animationUseful: boolean): AnimationConfig {
  return {
    default_mode: animationUseful ? 'manual' : 'manual',
    default_speed: 1,
    allowed_speeds: [0.5, 1, 1.5, 2],
    respects_reduced_motion: true,
    supports_loop: true,
    uses_visual_sync: usesVisualSync,
  };
}

function sanitizeStateObject(raw: unknown): Record<string, string | number | boolean | null> {
  if (!isObj(raw)) return {};
  const out: Record<string, string | number | boolean | null> = {};
  const entries = Object.entries(raw).slice(0, 10);
  for (const [k, v] of entries) {
    const key = k.trim().slice(0, 40);
    if (!key) continue;
    if (v === null || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) {
      out[key] = v;
    } else if (typeof v === 'string') {
      out[key] = v.trim().slice(0, 120);
    }
  }
  return out;
}

export interface SequenceValidationOutcome {
  ok: boolean;
  issues: string[];
  result: LearningSequenceResult | null;
}

export function validateLearningSequence(
  raw: unknown,
  ctx: {
    topicFallback: string;
    subjectFallback: string | null;
    language: string;
    studentLevel: StudentLevel;
    visualSpec: VisualSpec | null;
  },
): SequenceValidationOutcome {
  if (!isObj(raw)) {
    return { ok: false, issues: ['Top-level response must be a JSON object.'], result: null };
  }

  const warnings: string[] = [];
  const sequenceNecessary = raw.sequence_necessary !== false;
  const necessityReason =
    asStr(raw.necessity_reason, 360) ||
    (sequenceNecessary ? 'Sequential steps help clarify this concept.' : 'A step-by-step sequence is not essential here.');
  const animationUseful = Boolean(raw.animation_useful) && sequenceNecessary;
  const topic = asStr(raw.topic, 160) || ctx.topicFallback;
  const subject = asStr(raw.subject, 100) || ctx.subjectFallback;
  const sequenceType = asStr(raw.sequence_type, 60) || 'general_sequence';

  if (!sequenceNecessary) {
    return {
      ok: true,
      issues: [],
      result: {
        schema_version: '1.0',
        generation_mode: 'ai',
        sequence_necessary: false,
        necessity_reason: necessityReason,
        animation_useful: false,
        topic,
        subject,
        sequence_type: sequenceType,
        language: ctx.language,
        student_level: ctx.studentLevel,
        total_steps: 0,
        steps: [],
        visual_spec: ctx.visualSpec,
        animation_config: buildAnimationConfig(Boolean(ctx.visualSpec), false),
        warnings,
      },
    };
  }

  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  if (rawSteps.length === 0) {
    return {
      ok: false,
      issues: ['sequence_necessary is true, but steps array is empty.'],
      result: null,
    };
  }

  const validComponentIds = new Set<string>([
    ...(ctx.visualSpec?.components || []).map((c) => c.id),
    ...(ctx.visualSpec?.timeline_events || []).map((e) => e.id),
    ...(ctx.visualSpec?.map_data?.markers || []).map((m) => m.id),
  ]);

  const steps: SequenceStep[] = [];
  rawSteps.slice(0, 12).forEach((rs) => {
    if (!isObj(rs)) return;
    const title = asStr(rs.title, 160);
    const explanation = asStr(rs.explanation, 900);
    if (!title || !explanation) return;

    const stepNum = steps.length + 1;
    const rawHighlights = Array.isArray(rs.highlighted_components) ? rs.highlighted_components : [];
    const highlighted_components: string[] = [];
    for (const hid of rawHighlights) {
      if (typeof hid !== 'string') continue;
      const cleanId = hid.trim();
      if (!cleanId) continue;
      if (validComponentIds.size > 0 && !validComponentIds.has(cleanId)) {
        warnings.push(`Step ${stepNum}: removed unknown highlighted_component "${cleanId}".`);
        continue;
      }
      if (!highlighted_components.includes(cleanId)) highlighted_components.push(cleanId);
    }

    const trRaw = isObj(rs.transition) ? rs.transition : {};
    const effectRaw = asStr(trRaw.effect, 20) as TransitionEffect | null;
    const effect: TransitionEffect = effectRaw && VALID_EFFECTS.has(effectRaw) ? effectRaw : 'highlight';

    const vsRaw = isObj(rs.visual_state) ? rs.visual_state : {};
    const cpRaw = isObj(rs.checkpoint) ? rs.checkpoint : null;
    const cpQ = cpRaw ? asStr(cpRaw.question, 260) : null;
    const cpA = cpRaw ? asStr(cpRaw.answer, 320) : null;

    steps.push({
      step_number: stepNum,
      title,
      title_i18n: asI18n(rs.title_i18n),
      explanation,
      explanation_i18n: asI18n(rs.explanation_i18n),
      state: sanitizeStateObject(rs.state),
      active_code_or_formula: asStr(rs.active_code_or_formula, 400),
      visual_state: {
        stage_index:
          typeof vsRaw.stage_index === 'number' && Number.isInteger(vsRaw.stage_index)
            ? vsRaw.stage_index
            : stepNum,
        phase: asStr(vsRaw.phase, 60),
        motion_hint: asStr(vsRaw.motion_hint, 120),
      },
      highlighted_components,
      transition: {
        effect,
        duration_ms: clampInt(trRaw.duration_ms, 100, 1200, 420),
        auto_advance_ms: clampInt(trRaw.auto_advance_ms, 1500, 9000, 3800),
        description: asStr(trRaw.description, 160),
      },
      student_takeaway: asStr(rs.student_takeaway, 260),
      checkpoint: cpQ && cpA ? { question: cpQ, answer: cpA } : null,
    });
  });

  if (steps.length === 0) {
    return {
      ok: false,
      issues: ['No valid steps containing both title and explanation were found.'],
      result: null,
    };
  }

  return {
    ok: true,
    issues: [],
    result: {
      schema_version: '1.0',
      generation_mode: 'ai',
      sequence_necessary: true,
      necessity_reason: necessityReason,
      animation_useful: animationUseful,
      topic,
      subject,
      sequence_type: sequenceType,
      language: ctx.language,
      student_level: ctx.studentLevel,
      total_steps: steps.length,
      steps,
      visual_spec: ctx.visualSpec,
      animation_config: buildAnimationConfig(Boolean(ctx.visualSpec), animationUseful),
      warnings,
    },
  };
}

/**
 * Honest subject-agnostic offline fallback.
 * Converts ONLY existing supplied steps/components/timeline events into playable stages.
 */
export function buildSequenceOfflineFallback(params: {
  topicText: string;
  concept?: Partial<ConceptAnalysisResult>;
  explanation?: Partial<ExplanationResult>;
  visualSpec: VisualSpec | null;
  studentLevel: StudentLevel;
  language: string;
}): LearningSequenceResult {
  const topic =
    params.concept?.identification?.topic ||
    params.explanation?.topic ||
    params.visualSpec?.title ||
    params.topicText.slice(0, 120) ||
    'Topic';
  const subject = params.concept?.identification?.subject || params.explanation?.subject || null;

  const steps: SequenceStep[] = [];
  const srcProcess =
    params.concept?.concept_analysis?.process?.length
      ? params.concept.concept_analysis.process
      : params.explanation?.explanation?.step_by_step || [];

  if (srcProcess.length > 0) {
    srcProcess.slice(0, 10).forEach((s, idx) => {
      steps.push({
        step_number: idx + 1,
        title: s.title,
        explanation: s.description || s.title,
        state: {},
        active_code_or_formula: null,
        visual_state: { stage_index: idx + 1, phase: null, motion_hint: null },
        highlighted_components: [],
        transition: { effect: 'highlight', duration_ms: 400, auto_advance_ms: 3500, description: null },
        student_takeaway: null,
        checkpoint: null,
      });
    });
  } else if (params.visualSpec?.timeline_events?.length) {
    params.visualSpec.timeline_events.slice(0, 10).forEach((ev, idx) => {
      steps.push({
        step_number: idx + 1,
        title: `${ev.date_label}: ${ev.title}`,
        explanation: ev.description || ev.title,
        state: { date: ev.date_label },
        active_code_or_formula: null,
        visual_state: { stage_index: idx + 1, phase: ev.date_label, motion_hint: null },
        highlighted_components: [ev.id],
        transition: { effect: 'slide', duration_ms: 400, auto_advance_ms: 3500, description: null },
        student_takeaway: null,
        checkpoint: null,
      });
    });
  } else if (params.visualSpec?.components?.length) {
    params.visualSpec.components.slice(0, 10).forEach((c, idx) => {
      steps.push({
        step_number: idx + 1,
        title: c.label,
        explanation: c.description || `Stage ${idx + 1}: ${c.label}.`,
        state: {},
        active_code_or_formula: null,
        visual_state: { stage_index: c.stage || idx + 1, phase: c.type, motion_hint: null },
        highlighted_components: [c.id],
        transition: { effect: 'highlight', duration_ms: 400, auto_advance_ms: 3500, description: null },
        student_takeaway: null,
        checkpoint: null,
      });
    });
  }

  return {
    schema_version: '1.0',
    generation_mode: 'offline_fallback',
    sequence_necessary: steps.length > 0,
    necessity_reason:
      steps.length > 0
        ? 'Built playable sequence directly from your supplied structured steps/visuals.'
        : 'AI provider is not configured and no pre-structured steps were supplied.',
    animation_useful: steps.length > 1,
    topic,
    subject,
    sequence_type: 'general_sequence',
    language: params.language,
    student_level: params.studentLevel,
    total_steps: steps.length,
    steps,
    visual_spec: params.visualSpec,
    animation_config: buildAnimationConfig(Boolean(params.visualSpec), steps.length > 1),
    warnings: [
      'AI provider not configured — converted only verified supplied steps/visual components without fabricating facts.',
    ],
  };
}
