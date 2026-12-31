/**
 * LabTouch — AI Assessment & Personalised Learning Engine Types
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type LocalizedText } from '../visual/types.js';

export type AssessmentQuestionType =
  | 'mcq_single'
  | 'mcq_multi'
  | 'true_false'
  | 'fill_blank'
  | 'matching'
  | 'ordering'
  | 'short_answer'
  | 'descriptive'
  | 'problem_solving'
  | 'diagram_based'
  | 'scenario'
  | 'practical_application'
  | 'code_based';

export type AssessmentMode = 'practice' | 'test' | 'revision' | 'adaptive';

export type MasteryStatus = 'mastered' | 'needs_improvement' | 'not_yet_mastered';

export type RecommendationAction =
  | 'review_explanation'
  | 'watch_video'
  | 'step_by_step'
  | 'try_simulation'
  | 'practice_activity'
  | 'retake_assessment'
  | 'next_topic';

export interface LearningObjective {
  id: string;
  label: string;
  concept_tag: string;
}

export interface RubricCriterion {
  id: string;
  criterion: string;
  keywords: string[];
  weight: number;
}

export interface AssessmentQuestion {
  question_id: string;
  question_type: AssessmentQuestionType;
  difficulty: StudentLevel;
  objective_id: string;
  concept_tag: string;
  prompt: string;
  prompt_i18n?: LocalizedText;
  code_snippet?: string | null;
  diagram_note?: string | null;
  max_marks: number;
  hint: string;
  explanation: string;
  misconception_note?: string | null;

  // Objective fields
  options?: string[];
  correct_index?: number;
  correct_indices?: number[];
  correct_boolean?: boolean;
  blanks?: Array<{ id: string; accepted_answers: string[]; numeric_tolerance?: number | null }>;
  template_text?: string;
  pairs?: Array<{ id: string; left: string; right: string }>;
  items?: string[];
  correct_order?: string[];

  // Math / code / subjective fields
  expected_numeric?: number | null;
  numeric_tolerance?: number | null;
  verification_formula?: string | null;
  verification_vars?: Record<string, number> | null;
  accepted_answers?: string[];
  rubric_criteria?: RubricCriterion[];
  reference_points?: string[];
  expected_output?: string | null;
}

export interface AssessmentResult {
  schema_version: '1.0';
  assessment_id: string;
  generation_mode: 'ai' | 'offline_fallback';
  mode: AssessmentMode;
  topic: string;
  subject: string | null;
  title: string;
  title_i18n?: LocalizedText;
  language: string;
  student_level: StudentLevel;
  time_limit_seconds: number | null;
  learning_objectives: LearningObjective[];
  questions: AssessmentQuestion[];
  validation: {
    valid: boolean;
    errors: string[];
    warnings: string[];
    checked_rules: string[];
  };
  warnings: string[];
}

export interface RubricEvaluationBreakdown {
  conceptual_accuracy: number;
  completeness: number;
  relevance: number;
  explanation_quality: number;
  missing_points: string[];
}

export interface QuestionEvaluation {
  question_id: string;
  question_type: AssessmentQuestionType;
  objective_id: string;
  concept_tag: string;
  difficulty: StudentLevel;
  status: 'correct' | 'partial' | 'incorrect' | 'needs_review';
  score: number;
  max_marks: number;
  percentage: number;
  feedback_title: string;
  feedback_message: string;
  hint: string | null;
  explanation: string;
  evaluation_method: 'deterministic' | 'formula_verified' | 'rubric_heuristic' | 'rubric_ai';
  needs_review: boolean;
  rubric_breakdown?: RubricEvaluationBreakdown | null;
  allow_retry: boolean;
  details: string[];
}

export interface ConceptPerformance {
  concept_tag: string;
  objective_id: string;
  objective_label: string;
  earned: number;
  possible: number;
  accuracy_pct: number;
  status: MasteryStatus;
  questions_count: number;
}

export interface DifficultyPerformance {
  difficulty: StudentLevel;
  earned: number;
  possible: number;
  accuracy_pct: number;
  count: number;
}

export interface LearningRecommendation {
  id: string;
  action: RecommendationAction;
  target_engine: 'explanation' | 'video' | 'sequence' | 'simulation' | 'activity' | 'assessment';
  topic: string;
  concept_tag: string | null;
  difficulty: StudentLevel;
  priority: 'high' | 'medium' | 'low';
  title: string;
  reason: string;
}

export interface SubmissionAttemptRecord {
  attempt_id: string;
  assessment_id: string;
  topic: string;
  subject: string | null;
  mode: AssessmentMode;
  language: string;
  submitted_at: string;
  time_taken_seconds: number;
  hints_used: number;
  total_score: number;
  max_score: number;
  percentage: number;
  correct_count: number;
  partial_count: number;
  incorrect_count: number;
  needs_review_count: number;
  question_results: QuestionEvaluation[];
  concept_performance: ConceptPerformance[];
  difficulty_performance: DifficultyPerformance[];
  mastered_objectives: string[];
  learning_gaps: string[];
  recommendations: LearningRecommendation[];
  adaptive_difficulty: {
    previous: StudentLevel;
    recommended: StudentLevel;
    changed: boolean;
    reason: string;
    signals: {
      recent_accuracy_pct: number;
      hints_used: number;
      consistency: number;
      attempts_considered: number;
    };
  };
}

export interface TopicMasteryRecord {
  topic: string;
  subject: string | null;
  status: 'attempted' | 'completed' | 'mastered';
  attempts: number;
  best_pct: number;
  latest_pct: number;
  total_time_seconds: number;
  last_practiced_at: string;
  weak_concepts: string[];
  mastered_concepts: string[];
}

export interface StudentLearningProfile {
  student_id: string;
  created_at: string;
  updated_at: string;
  current_difficulty: StudentLevel;
  topics_studied: string[];
  topics_completed: string[];
  topics_mastered: string[];
  topic_records: Record<string, TopicMasteryRecord>;
  total_attempts: number;
  total_correct: number;
  total_partial: number;
  total_incorrect: number;
  total_time_seconds: number;
  overall_accuracy_pct: number | null; // null when insufficient data!
  objectives_mastered: string[];
  weak_concepts: string[];
  current_streak: number;
  best_streak: number;
  accuracy_trend: Array<{ label: string; topic: string; percentage: number; submitted_at: string }>;
  history: SubmissionAttemptRecord[];
}

export interface GenerateAssessmentRequest {
  studentId?: unknown;
  topicText?: unknown;
  concept?: Partial<ConceptAnalysisResult> | unknown;
  teachingPlan?: Partial<TeachingSelectionResult> | unknown;
  explanation?: Partial<ExplanationResult> | unknown;
  mode?: unknown;
  studentLevel?: unknown;
  outputLanguage?: unknown;
  questionCount?: unknown;
  questionTypes?: unknown;
  timeLimitSeconds?: unknown;
  weakConcepts?: unknown;
  allowOfflineFallback?: unknown;
}

export interface EvaluateAnswerRequest {
  studentId?: unknown;
  question: AssessmentQuestion;
  response: unknown;
  language?: unknown;
  useAiRubric?: unknown;
}

export interface SubmitAssessmentRequest {
  studentId?: unknown;
  assessment: AssessmentResult;
  answers: Record<string, unknown>;
  timeTakenSeconds?: unknown;
  hintsUsed?: unknown;
  useAiRubric?: unknown;
}
