/**
 * LabTouch — Universal Interactive Learning Activity Engine Types
 * Supports 11 modular, extensible activity types across every school subject.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type VisualSpec } from '../visual/types.js';
import { type LearningSequenceResult } from '../sequence/types.js';
import { type SimulationSpec } from '../simulation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';

export type ActivityType =
  | 'mcq_single'
  | 'mcq_multi'
  | 'fill_blank'
  | 'matching'
  | 'ordering'
  | 'drag_drop_classify'
  | 'problem_solving'
  | 'puzzle'
  | 'scenario'
  | 'diagram_label'
  | 'simulation_challenge';

export interface LocalizedText {
  en?: string;
  ta?: string;
}

export interface ActivityScoring {
  points: number;
  allow_partial: boolean;
  allow_retry: boolean;
  exploratory_fair: boolean;
}

export interface BlankItem {
  id: string;
  placeholder?: string;
  accepted_answers: string[];
  numeric_tolerance?: number | null;
}

export interface MatchingPair {
  id: string;
  left: string;
  right: string;
}

export interface ClassifyCard {
  id: string;
  label: string;
  correct_category: string;
}

export interface DiagramTarget {
  id: string;
  clue: string;
  correct_label: string;
}

export interface SimChallengeConfig {
  target_output_id: string;
  target_label: string;
  target_value: number;
  tolerance: number;
  unit?: string;
  /** Optional embedded mini simulation spec so the challenge works standalone */
  mini_variables?: Array<{
    id: string;
    label: string;
    unit: string;
    min: number;
    max: number;
    step: number;
    default: number;
  }>;
  formula?: string | null;
}

export interface ActivityItem {
  activity_id: string;
  topic: string;
  subject: string | null;
  activity_type: ActivityType;
  title: string;
  title_i18n?: LocalizedText;
  difficulty: StudentLevel;
  instructions: string;
  instructions_i18n?: LocalizedText;
  prompt: string;
  code_snippet?: string | null;
  learning_objective: string;
  hint: string;
  explanation: string;
  misconception_note?: string | null;
  scoring: ActivityScoring;

  // Type-specific structured payloads (only relevant fields populated)
  options?: string[];
  correct_index?: number;
  correct_indices?: number[];
  valid_option_indices?: number[];

  template_text?: string;
  blanks?: BlankItem[];

  pairs?: MatchingPair[];

  items?: string[];
  correct_order?: string[];

  categories?: string[];
  cards?: ClassifyCard[];

  expected_numeric?: number | null;
  numeric_tolerance?: number | null;
  accepted_answers?: string[];
  rubric_keywords?: string[];
  verification_formula?: string | null;
  verification_vars?: Record<string, number> | null;

  targets?: DiagramTarget[];
  label_bank?: string[];

  sim_challenge?: SimChallengeConfig | null;
}

export interface ActivityGenerationResult {
  schema_version: '1.0';
  generation_mode: 'ai' | 'offline_fallback';
  topic: string;
  subject: string | null;
  language: string;
  student_level: StudentLevel;
  recommended_count: number;
  selection_reason: string;
  activities: ActivityItem[];
  validation: {
    valid: boolean;
    errors: string[];
    warnings: string[];
    checked_rules: string[];
  };
  warnings: string[];
}

export interface GenerateActivityRequest {
  concept?: Partial<ConceptAnalysisResult> | unknown;
  teachingPlan?: Partial<TeachingSelectionResult> | unknown;
  explanation?: Partial<ExplanationResult> | unknown;
  visual?: Partial<VisualSpec> | unknown;
  sequence?: Partial<LearningSequenceResult> | unknown;
  simulation?: Partial<SimulationSpec> | unknown;
  topicText?: unknown;
  activityTypes?: unknown;
  studentLevel?: unknown;
  outputLanguage?: unknown;
  count?: unknown;
  allowOfflineFallback?: unknown;
}

export type EvaluationStatus = 'correct' | 'partial' | 'incorrect';

export interface EvaluateActivityRequest {
  sessionId?: unknown;
  activity: ActivityItem;
  response: unknown;
  attemptNumber?: unknown;
  timeTakenSeconds?: unknown;
  currentDifficulty?: unknown;
}

export interface EvaluationResult {
  activity_id: string;
  activity_type: ActivityType;
  topic: string;
  status: EvaluationStatus;
  score: number;
  max_score: number;
  accuracy: number;
  attempt_number: number;
  feedback_title: string;
  feedback_message: string;
  hint: string | null;
  explanation: string;
  misconception_note: string | null;
  allow_retry: boolean;
  details: string[];
  difficulty_update: {
    previous: StudentLevel;
    recommended: StudentLevel;
    changed: boolean;
    reason: string;
  };
  progress: StudentProgressSummary;
}

export interface TopicProgressEntry {
  topic: string;
  subject: string | null;
  completed: number;
  correct: number;
  partial: number;
  incorrect: number;
  accuracy_pct: number;
  last_difficulty: StudentLevel;
}

export interface ProgressHistoryEntry {
  activity_id: string;
  topic: string;
  activity_type: ActivityType;
  status: EvaluationStatus;
  score: number;
  max_score: number;
  difficulty: StudentLevel;
  attempt_number: number;
  timestamp: string;
}

export interface StudentProgressSummary {
  session_id: string;
  total_completed: number;
  correct_count: number;
  partial_count: number;
  incorrect_count: number;
  total_score: number;
  max_possible_score: number;
  accuracy_pct: number;
  current_streak: number;
  best_streak: number;
  current_difficulty: StudentLevel;
  milestones: string[];
  topics_practiced: TopicProgressEntry[];
  strengths: string[];
  needs_improvement: string[];
  recommended_next_activity: {
    activity_type: ActivityType;
    difficulty: StudentLevel;
    topic: string | null;
    reason: string;
  };
  recent_history: ProgressHistoryEntry[];
}
