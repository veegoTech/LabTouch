/**
 * LabTouch — Universal AI Concept Understanding Engine Types
 * Subject-agnostic structured JSON schema consumed by all future LabTouch engines.
 * Unavailable fields use null or empty arrays — never fabricated values.
 */

import { type UploadedFilePayload } from '../shared.js';

export type ConceptInputType =
  | 'topic'
  | 'question'
  | 'paragraph'
  | 'pdf'
  | 'image'
  | 'notes'
  | 'hybrid';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced' | 'unknown';

export type AnalysisStatus =
  | 'complete'
  | 'needs_clarification'
  | 'insufficient_input'
  | 'offline_limited';

export type AnalysisMode = 'ai' | 'offline_fallback';

export type ConceptRelationshipType =
  | 'depends_on'
  | 'causes'
  | 'leads_to'
  | 'part_of'
  | 'subclass_of'
  | 'next_step'
  | 'contrasts_with'
  | 'applies_to'
  | 'supports'
  | string; // Open-ended so non-standard relationships are never blocked

export interface ConceptComponent {
  name: string;
  role: string;
}

export interface ConceptProcessStep {
  step: number;
  title: string;
  description: string;
}

export interface TerminologyEntry {
  term: string;
  definition: string | null;
}

export interface RelationshipNode {
  id: string;
  label: string;
  role: 'main' | 'supporting' | 'subtopic' | 'prerequisite' | 'application' | string;
}

export interface RelationshipEdge {
  from: string;
  to: string;
  type: ConceptRelationshipType;
  label: string | null;
}

export interface ConceptInputRecord {
  type: ConceptInputType;
  original_content: string | null;
  file_meta: {
    name: string;
    mime_type: string;
    size_bytes: number;
  } | null;
  language: string;
  declared_academic_level: string | null;
  clarification_context: string | null;
}

export interface ConceptIdentification {
  subject: string | null;
  topic: string | null;
  subtopic: string | null;
  subtopics: string[];
  concept_categories: string[];
  academic_level: string | null;
  difficulty: DifficultyLevel;
  terminology: TerminologyEntry[];
}

export interface ConceptAnalysisDetails {
  core_idea: string | null;
  importance: string | null;
  problem_solved: string | null;
  how_it_works: string | null;
  components: ConceptComponent[];
  component_connections: string[];
  rules_or_principles: string[];
  process: ConceptProcessStep[];
  applications: string[];
  misconceptions: string[];
}

export interface ConceptRelationships {
  main_concept: string | null;
  concepts: RelationshipNode[];
  connections: RelationshipEdge[];
}

export interface LearningRequirements {
  recommended_level: DifficultyLevel;
  recommended_depth: 'overview' | 'foundational' | 'detailed' | 'rigorous' | null;
  complexity: 'low' | 'medium' | 'high' | null;
  abstractness: 'concrete' | 'moderate' | 'abstract' | null;
  practical_requirement: 'none' | 'low' | 'moderate' | 'high' | null;
  mathematical_requirement: 'none' | 'basic' | 'moderate' | 'advanced' | null;
  required_knowledge: string[];
  learning_objectives: string[];
}

export interface ClarificationPrompt {
  needed: boolean;
  reason: string | null;
  question: string | null;
  suggested_interpretations: string[];
}

export interface ConfidenceScores {
  subject_identification: number;
  concept_understanding: number;
  ambiguity: number;
}

export interface ConceptAnalysisResult {
  schema_version: '1.0';
  status: AnalysisStatus;
  analysis_mode: AnalysisMode;
  input: ConceptInputRecord;
  identification: ConceptIdentification;
  concept_analysis: ConceptAnalysisDetails;
  relationships: ConceptRelationships;
  learning_requirements: LearningRequirements;
  clarification: ClarificationPrompt;
  confidence: ConfidenceScores;
  warnings: string[];
}

export interface AnalyzeConceptRequest {
  inputText?: unknown;
  inputType?: unknown;
  gradeLevel?: unknown;
  outputLanguage?: unknown;
  clarificationAnswer?: unknown;
  allowOfflineFallback?: unknown;
  file?: UploadedFilePayload;
}
