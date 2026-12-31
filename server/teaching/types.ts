/**
 * LabTouch — Intelligent Teaching Method Selector Types
 * Flexible, extensible schema consumed by downstream teaching engines.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';

export type StudentLevel = 'beginner' | 'intermediate' | 'advanced';

export type BuiltInTeachingMethodId =
  | 'text_explanation'
  | 'step_by_step_explanation'
  | 'diagram'
  | 'interactive_simulation'
  | 'animation'
  | 'interactive_activity'
  | 'real_world_examples'
  | 'timeline'
  | 'map_geographic'
  | 'graphs_charts'
  | 'video_explanation'
  | 'comparison';

export type TeachingMethodId = BuiltInTeachingMethodId | string;

export type SelectionMode = 'ai' | 'heuristic_fallback';

export type DownstreamEngineId =
  | 'explanation_engine'
  | 'diagram_engine'
  | 'animation_engine'
  | 'simulation_engine'
  | 'activity_engine'
  | 'video_engine'
  | 'assessment_engine'
  | string;

export interface TeachingMethodDefinition {
  id: TeachingMethodId;
  label: string;
  description: string;
  downstreamEngine: DownstreamEngineId;
  requiresExternalMedia?: boolean;
  existingIntegration?: string | null;
}

export interface MethodScores {
  relevance_score: number;       // 0–100
  educational_value: number;     // 0–100
  concept_suitability: number;   // 0–100
  interaction_value: number;     // 0–100
  complexity_suitability: number;// 0–100
  overall_score: number;         // 0–100 weighted composite
}

export interface DownstreamEngineBrief {
  target_engine: DownstreamEngineId;
  goal: string;
  focus_points: string[];
  required_elements: string[];
  student_level_guidance: string;
  integration_hint: string | null;
}

export interface SelectedTeachingMethod {
  method: TeachingMethodId;
  label: string;
  priority: number;
  tier: 'primary' | 'secondary';
  scores: MethodScores;
  reason: string;
  downstream_brief: DownstreamEngineBrief;
}

export interface ExcludedTeachingMethod {
  method: TeachingMethodId;
  label: string;
  scores: MethodScores;
  reason: string;
}

export interface LearningSequenceStep {
  order: number;
  stage: string;
  method: TeachingMethodId | 'introduction' | 'assessment';
  title: string;
  purpose: string;
}

export interface LearningPreferences {
  preferVisual?: boolean;
  preferInteractive?: boolean;
  preferConcise?: boolean;
  excludeMethods?: string[];
  includeVideoStoryboard?: boolean;
}

export interface TeachingSelectionResult {
  schema_version: '1.0';
  selection_mode: SelectionMode;
  topic: string;
  subject: string | null;
  student_level: StudentLevel;
  level_source: 'explicit' | 'concept_recommendation' | 'default_fallback';
  adaptation_notes: string[];
  teaching_plan: {
    primary_methods: SelectedTeachingMethod[];
    secondary_methods: SelectedTeachingMethod[];
    excluded_methods: ExcludedTeachingMethod[];
  };
  learning_sequence: LearningSequenceStep[];
  assessment_integration: {
    include_assessment: boolean;
    target_engine: 'assessment_engine';
    focus_concepts: string[];
    misconceptions_to_test: string[];
  };
  warnings: string[];
}

export interface SelectTeachingMethodsRequest {
  concept?: Partial<ConceptAnalysisResult> | unknown;
  studentLevel?: unknown;
  preferences?: LearningPreferences;
  outputLanguage?: unknown;
  allowOfflineFallback?: unknown;
}
