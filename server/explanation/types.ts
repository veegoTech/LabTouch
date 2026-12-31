/**
 * LabTouch — Universal Explanation Engine Types
 * Subject-agnostic, nullable-safe structured explanation JSON consumed by
 * the frontend Explanation Viewer and referenced by future visual/interactive engines.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';

export type ExplanationGenerationMode = 'ai' | 'offline_fallback';

export interface ExplanationCodeBlock {
  language: string;
  caption: string | null;
  code: string;
}

export interface ExplanationTable {
  caption: string | null;
  headers: string[];
  rows: string[][];
}

export interface ExplanationSection {
  heading: string;
  content: string;
  bullets: string[];
  formulas: string[];
  code_blocks: ExplanationCodeBlock[];
  table: ExplanationTable | null;
}

export interface ExplanationTerm {
  term: string;
  meaning: string;
}

export interface ExplanationExample {
  title: string;
  description: string;
}

export interface ExplanationStep {
  step: number;
  title: string;
  description: string;
}

export interface CommonMistakeItem {
  mistake: string;
  correction: string;
}

export interface VisualReference {
  target_engine: string;
  method: string;
  title: string;
  context: string;
  key_items: string[];
  variables_or_dates: string[];
}

export interface KnowledgeCheckItem {
  question: string;
  hint: string | null;
  answer: string;
}

export interface ExplanationBody {
  introduction: string | null;
  definition: string | null;
  importance: string | null;
  how_it_works: string | null;
  key_terms: ExplanationTerm[];
  sections: ExplanationSection[];
  real_world_examples: ExplanationExample[];
  step_by_step: ExplanationStep[];
  important_points: string[];
  common_mistakes: CommonMistakeItem[];
  summary: string | null;
}

export interface ExplanationResult {
  schema_version: '1.0';
  generation_mode: ExplanationGenerationMode;
  topic: string;
  subject: string | null;
  language: string;
  student_level: StudentLevel;
  level_source: 'explicit' | 'concept_recommendation' | 'default_fallback';
  student_question: string | null;
  explanation: ExplanationBody;
  visual_references: VisualReference[];
  knowledge_check: KnowledgeCheckItem[];
  learning_objectives: string[];
  warnings: string[];
}

export interface GenerateExplanationRequest {
  concept?: Partial<ConceptAnalysisResult> | unknown;
  teachingPlan?: Partial<TeachingSelectionResult> | unknown;
  topicText?: unknown;
  studentLevel?: unknown;
  outputLanguage?: unknown;
  studentQuestion?: unknown;
  allowOfflineFallback?: unknown;
}
