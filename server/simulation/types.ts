/**
 * LabTouch — Universal Interactive Simulation Engine Types
 * Declarative, safe, subject-agnostic simulation specifications.
 * AI generates the spec JSON; the deterministic executor computes every result
 * without eval(), new Function(), or untrusted AI-generated JavaScript.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type LocalizedText } from '../visual/types.js';

export type SimulationCategory =
  | 'scientific'
  | 'math'
  | 'programming'
  | 'economic'
  | 'process'
  | 'graph'
  | 'general';

export type ControlKind = 'slider' | 'number' | 'toggle' | 'select';

export interface SimVariableOption {
  label: string;
  value: number;
}

export interface SimulationVariable {
  id: string;
  label: string;
  label_i18n?: LocalizedText;
  control: ControlKind;
  unit: string;
  default: number;
  min: number;
  max: number;
  step: number;
  options?: SimVariableOption[];
}

export interface SimulationOutput {
  id: string;
  label: string;
  label_i18n?: LocalizedText;
  unit: string;
  /** Safe declarative math formula referencing variable/output IDs (ZERO eval) */
  formula: string;
  precision?: number;
  min_display?: number | null;
  max_display?: number | null;
  description?: string | null;
}

export interface SimulationCurve {
  id: string;
  label: string;
  label_i18n?: LocalizedText;
  color?: string | null;
  /** Safe expression using variable `x` plus any simulation variable/output ID */
  formula_x: string;
}

export interface SimulationVisualization {
  type: SimulationCategory;
  x_label?: string | null;
  y_label?: string | null;
  x_min?: number | null;
  x_max?: number | null;
  y_min?: number | null;
  y_max?: number | null;
  curves?: SimulationCurve[];
  program_mode?: 'for_loop' | 'binary_search' | 'custom_steps' | null;
  primary_output_id?: string | null;
  secondary_output_id?: string | null;
  note?: string | null;
}

export interface SimulationExperiment {
  id: string;
  title: string;
  instruction: string;
  preset_values: Record<string, number>;
  expected_insight: string;
}

export interface ObservationQuestion {
  question: string;
  answer: string;
}

export interface SimulationSpec {
  id: string;
  topic: string;
  subject: string | null;
  simulation_type: SimulationCategory;
  title: string;
  title_i18n?: LocalizedText;
  description: string;
  variables: SimulationVariable[];
  outputs: SimulationOutput[];
  visualization: SimulationVisualization;
  experiments: SimulationExperiment[];
  observation_questions: ObservationQuestion[];
  model_limitations: string[];
  learning_objectives: string[];
  learning_takeaway: string | null;
}

export interface SimulationValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  checked_rules: string[];
}

export interface SimulationGenerationResult {
  schema_version: '1.0';
  generation_mode: 'ai' | 'offline_fallback';
  simulation_necessary: boolean;
  necessity_reason: string;
  topic: string;
  subject: string | null;
  language: string;
  student_level: StudentLevel;
  simulation: SimulationSpec | null;
  validation: SimulationValidationReport;
  warnings: string[];
}

export interface GenerateSimulationRequest {
  concept?: Partial<ConceptAnalysisResult> | unknown;
  teachingPlan?: Partial<TeachingSelectionResult> | unknown;
  explanation?: Partial<ExplanationResult> | unknown;
  topicText?: unknown;
  simulationType?: unknown;
  studentLevel?: unknown;
  outputLanguage?: unknown;
  allowOfflineFallback?: unknown;
}
