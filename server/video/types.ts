/**
 * LabTouch — AI Video Explanation Engine Types
 * Supports BOTH:
 *  - Mode A: Browser-based interactive scene video player (zero external paid API)
 *  - Mode B: Optional external AI video provider layer (backend-only credentials)
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type LearningSequenceResult } from '../sequence/types.js';
import { type SimulationSpec } from '../simulation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type LocalizedText, type VisualSpec, type VisualType } from '../visual/types.js';

export type VideoMode = 'browser' | 'external';
export type SceneTransition = 'fade' | 'slide' | 'zoom' | 'wipe';
export type SceneMotion = 'step_highlight' | 'pulse' | 'pan' | 'none';
export type SceneVisualKind =
  | 'title_card'
  | 'diagram'
  | 'process_diagram'
  | 'flowchart'
  | 'concept_map'
  | 'graph_chart'
  | 'timeline'
  | 'map'
  | 'comparison'
  | 'code_walkthrough'
  | 'summary_card';

export interface VideoScene {
  scene_number: number;
  scene_id: string;
  title: string;
  title_i18n?: LocalizedText;
  duration_seconds: number;
  narration: string;
  narration_i18n?: LocalizedText;
  caption: string;
  caption_i18n?: LocalizedText;
  visual_kind: SceneVisualKind;
  visual_description: string;
  animation_instruction: string;
  motion: SceneMotion;
  transition: SceneTransition;
  background_theme: 'sky' | 'teal' | 'amber' | 'violet' | 'slate' | 'emerald';
  on_screen_labels: string[];
  key_points: string[];
  highlight_keywords: string[];
  code_snippet?: string | null;
  formula?: string | null;
  /** Optional embedded reusable VisualSpec rendered directly by js/visuals/renderers.js */
  visual_spec?: Partial<VisualSpec> | null;
  preferred_visual_type?: VisualType | null;
}

export interface VideoPlanResult {
  schema_version: '1.0';
  generation_mode: 'ai' | 'offline_fallback';
  render_mode_default: VideoMode;
  topic: string;
  subject: string | null;
  video_title: string;
  video_title_i18n?: LocalizedText;
  student_level: StudentLevel;
  language: string;
  teaching_style: string;
  learning_objectives: string[];
  estimated_duration_seconds: number;
  introduction: string;
  summary: string;
  scenes: VideoScene[];
  full_transcript: string;
  external_provider: ExternalVideoProviderStatus;
  validation: {
    valid: boolean;
    errors: string[];
    warnings: string[];
    checked_rules: string[];
  };
  warnings: string[];
}

export interface ExternalVideoProviderStatus {
  configured: boolean;
  provider_name: string | null;
  mode_available: boolean;
  message: string;
  downloadable_tts_audio: boolean;
}

export interface PlanVideoRequest {
  concept?: Partial<ConceptAnalysisResult> | unknown;
  teachingPlan?: Partial<TeachingSelectionResult> | unknown;
  explanation?: Partial<ExplanationResult> | unknown;
  visual?: Partial<VisualSpec> | unknown;
  sequence?: Partial<LearningSequenceResult> | unknown;
  simulation?: Partial<SimulationSpec> | unknown;
  topicText?: unknown;
  studentLevel?: unknown;
  outputLanguage?: unknown;
  durationPreference?: unknown; // 'short' | 'standard' | 'detailed'
  mode?: unknown;
  allowOfflineFallback?: unknown;
}

export interface RenderVideoRequest {
  plan: VideoPlanResult;
  mode?: unknown;
}

export interface VideoRenderJob {
  job_id: string;
  mode: VideoMode;
  status: 'ready' | 'queued' | 'processing' | 'completed' | 'unavailable' | 'failed';
  topic: string;
  created_at: string;
  updated_at: string;
  message: string;
  fallback_mode: VideoMode | null;
  video_url: string | null;
  provider_name: string | null;
  plan?: VideoPlanResult;
}
