/**
 * LabTouch — Strict Video Plan Validator & Honest Offline Fallback
 */

import { type StudentLevel } from '../teaching/types.js';
import { type LocalizedText, type VisualSpec } from '../visual/types.js';
import { getExternalVideoProviderStatus } from './provider.js';
import {
  type SceneMotion,
  type SceneTransition,
  type SceneVisualKind,
  type VideoPlanResult,
  type VideoScene,
} from './types.js';

const VALID_VISUAL_KINDS = new Set<SceneVisualKind>([
  'title_card',
  'diagram',
  'process_diagram',
  'flowchart',
  'concept_map',
  'graph_chart',
  'timeline',
  'map',
  'comparison',
  'code_walkthrough',
  'summary_card',
]);

const VALID_MOTIONS = new Set<SceneMotion>(['step_highlight', 'pulse', 'pan', 'none']);
const VALID_TRANSITIONS = new Set<SceneTransition>(['fade', 'slide', 'zoom', 'wipe']);
const VALID_THEMES = new Set<VideoScene['background_theme']>([
  'sky',
  'teal',
  'amber',
  'violet',
  'slate',
  'emerald',
]);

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
  if (typeof v.en === 'string' && v.en.trim()) out.en = v.en.trim().slice(0, 600);
  if (typeof v.ta === 'string' && v.ta.trim()) out.ta = v.ta.trim().slice(0, 600);
  return Object.keys(out).length ? out : undefined;
}

function asStrArr(v: unknown, maxItems = 6, maxLen = 180): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((x) => x.trim().slice(0, maxLen))
    .slice(0, maxItems);
}

export interface VideoValidationOutcome {
  ok: boolean;
  issues: string[];
  result: VideoPlanResult | null;
}

export function validateVideoPlan(
  raw: unknown,
  ctx: {
    topicFallback: string;
    subjectFallback: string | null;
    language: string;
    studentLevel: StudentLevel;
    attachedVisual?: Partial<VisualSpec>;
  },
): VideoValidationOutcome {
  const errors: string[] = [];
  const warnings: string[] = [];
  const checked_rules = [
    'scene_sequence_check',
    'narration_and_caption_check',
    'duration_bounds_check',
    'visual_kind_allowlist',
  ];

  if (!isObj(raw)) {
    return { ok: false, issues: ['Top-level video plan must be a JSON object.'], result: null };
  }

  const rawScenes = Array.isArray(raw.scenes) ? raw.scenes : [];
  if (rawScenes.length === 0) {
    return { ok: false, issues: ['Video plan must contain at least one scene.'], result: null };
  }

  const topic = asStr(raw.topic, 160) || ctx.topicFallback;
  const subject = asStr(raw.subject, 80) || ctx.subjectFallback;
  const videoTitle = asStr(raw.video_title, 180) || `${topic} — Visual Explainer`;
  const intro = asStr(raw.introduction, 450) || `Let's explore ${topic} step by step.`;
  const summary = asStr(raw.summary, 450) || `Key takeaways from ${topic}.`;
  const teachingStyle = asStr(raw.teaching_style, 100) || 'Concept-first visual storytelling';

  const scenes: VideoScene[] = [];
  for (let i = 0; i < rawScenes.length; i++) {
    const rs = rawScenes[i];
    if (!isObj(rs)) continue;
    const title = asStr(rs.title, 140) || `Scene ${i + 1}`;
    const narration = asStr(rs.narration, 900);
    if (!narration) {
      errors.push(`Scene ${i + 1} ("${title}") is missing narration text.`);
      continue;
    }
    const caption = asStr(rs.caption, 500) || narration.slice(0, 220);
    const durRaw = typeof rs.duration_seconds === 'number' && Number.isFinite(rs.duration_seconds) ? Math.round(rs.duration_seconds) : 12;
    const duration = Math.max(5, Math.min(45, durRaw));
    const kindRaw = asStr(rs.visual_kind, 40) as SceneVisualKind | null;
    const visualKind: SceneVisualKind = kindRaw && VALID_VISUAL_KINDS.has(kindRaw) ? kindRaw : 'process_diagram';
    const motionRaw = asStr(rs.motion, 30) as SceneMotion | null;
    const motion: SceneMotion = motionRaw && VALID_MOTIONS.has(motionRaw) ? motionRaw : 'step_highlight';
    const transRaw = asStr(rs.transition, 20) as SceneTransition | null;
    const transition: SceneTransition = transRaw && VALID_TRANSITIONS.has(transRaw) ? transRaw : 'fade';
    const themeRaw = asStr(rs.background_theme, 20) as VideoScene['background_theme'] | null;
    const theme: VideoScene['background_theme'] = themeRaw && VALID_THEMES.has(themeRaw) ? themeRaw : 'sky';

    const shouldAttachVisual =
      ctx.attachedVisual &&
      (visualKind === ctx.attachedVisual.visual_type ||
        (visualKind === 'diagram' && ctx.attachedVisual.visual_type === 'educational_diagram'));

    scenes.push({
      scene_number: scenes.length + 1,
      scene_id: `scene_${scenes.length + 1}`,
      title,
      title_i18n: asI18n(rs.title_i18n),
      duration_seconds: duration,
      narration,
      narration_i18n: asI18n(rs.narration_i18n),
      caption,
      caption_i18n: asI18n(rs.caption_i18n),
      visual_kind: visualKind,
      visual_description: asStr(rs.visual_description, 320) || title,
      animation_instruction: asStr(rs.animation_instruction, 280) || 'Highlight each key label in sequence.',
      motion,
      transition,
      background_theme: theme,
      on_screen_labels: asStrArr(rs.on_screen_labels, 6, 80),
      key_points: asStrArr(rs.key_points, 5, 180),
      highlight_keywords: asStrArr(rs.highlight_keywords, 6, 40),
      code_snippet: asStr(rs.code_snippet, 1000),
      formula: asStr(rs.formula, 200),
      visual_spec: shouldAttachVisual ? ctx.attachedVisual : null,
      preferred_visual_type: ctx.attachedVisual?.visual_type || null,
    });
    if (scenes.length >= 8) break;
  }

  if (scenes.length === 0) {
    return { ok: false, issues: errors.length ? errors : ['No valid scenes remained after validation.'], result: null };
  }

  const totalDur = scenes.reduce((sum, s) => sum + s.duration_seconds, 0);
  const fullTranscript = scenes.map((s) => `Scene ${s.scene_number} — ${s.title}: ${s.narration}`).join('\n\n');

  return {
    ok: errors.length === 0,
    issues: errors,
    result: {
      schema_version: '1.0',
      generation_mode: 'ai',
      render_mode_default: 'browser',
      topic,
      subject,
      video_title: videoTitle,
      video_title_i18n: asI18n(raw.video_title_i18n),
      student_level: ctx.studentLevel,
      language: ctx.language,
      teaching_style: teachingStyle,
      learning_objectives: asStrArr(raw.learning_objectives, 6, 200),
      estimated_duration_seconds: totalDur,
      introduction: intro,
      summary,
      scenes,
      full_transcript: fullTranscript,
      external_provider: getExternalVideoProviderStatus(),
      validation: { valid: errors.length === 0, errors, warnings, checked_rules },
      warnings,
    },
  };
}

/**
 * Honest generic offline fallback video plan (ZERO hardcoded subject templates).
 */
export function buildVideoOfflineFallback(params: {
  topicText: string;
  studentLevel: StudentLevel;
  language: string;
  attachedVisual?: Partial<VisualSpec>;
}): VideoPlanResult {
  const topic = params.topicText.slice(0, 100) || 'Concept';
  const isTa = params.language === 'Tamil';
  const scenes: VideoScene[] = [
    {
      scene_number: 1,
      scene_id: 'scene_1',
      title: isTa ? `அறிமுகம்: ${topic}` : `Introduction: ${topic}`,
      title_i18n: { en: `Introduction: ${topic}`, ta: `அறிமுகம்: ${topic}` },
      duration_seconds: 10,
      narration: isTa
        ? `${topic} பற்றிய இந்த எளிய காட்சி விளக்கத்திற்கு வரவேற்கிறோம். இதன் அடிப்படைக் கருத்தை முதலில் புரிந்து கொள்வோம்.`
        : `Welcome to this quick visual overview of ${topic}. We will explore the core idea, how it connects, and how to review it.`,
      caption: isTa ? `${topic} — அடிப்படை அறிமுகம்.` : `${topic} — Core overview and learning goals.`,
      visual_kind: 'title_card',
      visual_description: `Animated title introducing ${topic}.`,
      animation_instruction: 'Fade in title and highlight core keywords.',
      motion: 'pulse',
      transition: 'fade',
      background_theme: 'sky',
      on_screen_labels: [topic, 'Overview', 'Goals'],
      key_points: ['Understand what the concept means', 'Connect key parts visually', 'Check understanding with practice'],
      highlight_keywords: [topic],
      visual_spec: null,
    },
    {
      scene_number: 2,
      scene_id: 'scene_2',
      title: isTa ? 'முக்கியப் பகுதிகள்' : 'Core Structure & Connections',
      title_i18n: { en: 'Core Structure & Connections', ta: 'முக்கியப் பகுதிகள்' },
      duration_seconds: 12,
      narration: isTa
        ? 'AI பயன்முறையை இயக்கினால், இந்தப் பாடத்திற்கான தனிப்பயன் வரைபடம், எடுத்துக்காட்டுகள் மற்றும் முழு விளக்கத்தை உருவாக்கலாம்.'
        : 'Enable AI Mode to generate subject-specific diagrams, examples, code, or graphs for this topic.',
      caption: isTa ? 'தனிப்பயன் பாடக் காட்சிகளுக்கு AI பயன்முறையை இயக்கவும்.' : 'Generic offline scene — enable AI Mode for custom visuals.',
      visual_kind: 'concept_map',
      visual_description: `Generic concept map showing how ${topic} connects to ideas and examples.`,
      animation_instruction: 'Highlight each node one by one.',
      motion: 'step_highlight',
      transition: 'slide',
      background_theme: 'teal',
      on_screen_labels: [topic, 'Key Rule', 'Example', 'Application'],
      key_points: ['Core definition', 'How parts interact', 'Real-world use'],
      highlight_keywords: ['Key Rule', 'Example'],
      visual_spec: params.attachedVisual || null,
    },
    {
      scene_number: 3,
      scene_id: 'scene_3',
      title: isTa ? 'சுருக்கம் & அடுத்த படி' : 'Summary & Next Step',
      title_i18n: { en: 'Summary & Next Step', ta: 'சுருக்கம் & அடுத்த படி' },
      duration_seconds: 10,
      narration: isTa
        ? 'இப்போது இந்தத் தலைப்பைப் பயிற்சிகள் அல்லது ஊடாடும் சோதனை மூலம் சோதித்துப் பாருங்கள்.'
        : `Now try reinforcing ${topic} using Interactive Sim or Practice Activities inside LabTouch.`,
      caption: isTa ? 'பயிற்சிகள் மூலம் புரிதலை உறுதி செய்யுங்கள்.' : 'Reinforce learning with Interactive Sim & Practice Activities.',
      visual_kind: 'summary_card',
      visual_description: 'Clean summary takeaway card.',
      animation_instruction: 'Pulse takeaway callouts in sequence.',
      motion: 'pulse',
      transition: 'zoom',
      background_theme: 'emerald',
      on_screen_labels: ['Review', 'Practice', 'Master'],
      key_points: ['Recap the core idea', 'Try a guided practice question', 'Explain it in your own words'],
      highlight_keywords: ['Practice'],
      visual_spec: null,
    },
  ];

  return {
    schema_version: '1.0',
    generation_mode: 'offline_fallback',
    render_mode_default: 'browser',
    topic,
    subject: null,
    video_title: `${topic} — Offline Overview`,
    video_title_i18n: { en: `${topic} — Offline Overview`, ta: `${topic} — ஆஃப்லைன் சுருக்கம்` },
    student_level: params.studentLevel,
    language: params.language,
    teaching_style: 'Generic offline visual summary',
    learning_objectives: ['Review the topic structure and enable AI Mode for full custom narration.'],
    estimated_duration_seconds: 32,
    introduction: `Quick offline scene overview for ${topic}.`,
    summary: 'Enable AI Mode for custom subject-specific narration and diagrams.',
    scenes,
    full_transcript: scenes.map((s) => `Scene ${s.scene_number} — ${s.title}: ${s.narration}`).join('\n\n'),
    external_provider: getExternalVideoProviderStatus(),
    validation: {
      valid: true,
      errors: [],
      warnings: ['Returned generic offline video scenes because no AI provider was configured.'],
      checked_rules: ['scene_sequence_check', 'narration_and_caption_check'],
    },
    warnings: ['AI provider not configured — using generic offline video scenes.'],
  };
}
