/**
 * LabTouch — Universal Step-by-Step & Animation Engine Types
 * Flexible JSON schema supporting sequential explanations and animated state
 * transitions across ANY academic or non-academic subject.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type LocalizedText, type VisualSpec } from '../visual/types.js';

export type SequenceType =
  | 'scientific_process'
  | 'program_execution'
  | 'math_derivation'
  | 'physics_motion'
  | 'historical_progression'
  | 'language_construction'
  | 'agricultural_process'
  | 'business_workflow'
  | 'logical_algorithm'
  | 'general_sequence'
  | string;

export type TransitionEffect = 'fade' | 'slide' | 'pulse' | 'highlight' | 'step' | 'none';

export interface StepTransition {
  effect: TransitionEffect;
  duration_ms: number;
  auto_advance_ms: number;
  description: string | null;
}

export interface StepCheckpoint {
  question: string;
  answer: string;
}

export interface SequenceStep {
  step_number: number;
  title: string;
  title_i18n?: LocalizedText;
  explanation: string;
  explanation_i18n?: LocalizedText;
  /** Optional variable / metric snapshot (e.g. { i: 2, sum: 3, pH: 7.0 }) */
  state: Record<string, string | number | boolean | null>;
  /** Optional snippet or equation active at this step */
  active_code_or_formula: string | null;
  /** Optional visual metadata (e.g. diagram stage index, motion cue, phase label) */
  visual_state: {
    stage_index?: number | null;
    phase?: string | null;
    motion_hint?: string | null;
  };
  /** Component IDs from an attached VisualSpec to highlight on this step */
  highlighted_components: string[];
  transition: StepTransition;
  student_takeaway: string | null;
  /** Optional quick check-in question between steps */
  checkpoint: StepCheckpoint | null;
}

export interface AnimationConfig {
  default_mode: 'manual' | 'auto';
  default_speed: 0.5 | 1 | 1.5 | 2;
  allowed_speeds: number[];
  respects_reduced_motion: boolean;
  supports_loop: boolean;
  uses_visual_sync: boolean;
}

export interface LearningSequenceResult {
  schema_version: '1.0';
  generation_mode: 'ai' | 'offline_fallback';
  sequence_necessary: boolean;
  necessity_reason: string;
  animation_useful: boolean;
  topic: string;
  subject: string | null;
  sequence_type: SequenceType;
  language: string;
  student_level: StudentLevel;
  total_steps: number;
  steps: SequenceStep[];
  visual_spec: VisualSpec | null;
  animation_config: AnimationConfig;
  warnings: string[];
}

export interface GenerateSequenceRequest {
  concept?: Partial<ConceptAnalysisResult> | unknown;
  teachingPlan?: Partial<TeachingSelectionResult> | unknown;
  explanation?: Partial<ExplanationResult> | unknown;
  visual?: Partial<VisualSpec> | unknown;
  topicText?: unknown;
  studentLevel?: unknown;
  outputLanguage?: unknown;
  allowOfflineFallback?: unknown;
}
