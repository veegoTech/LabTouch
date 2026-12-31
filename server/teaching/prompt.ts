/**
 * LabTouch — Universal Teaching Method Selection Prompt & JSON Schema
 * ONE reusable, subject-agnostic prompt that evaluates all registered methods,
 * scores each on 5 educational criteria (0–100), selects only genuinely useful
 * primary/secondary methods, and plans an optimal learning sequence.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { getRegisteredTeachingMethods } from './registry.js';
import { type LearningPreferences, type StudentLevel } from './types.js';

export const TEACHING_SELECTOR_SYSTEM_INSTRUCTION = `You are LabTouch Pedagogy Engine, an expert universal instructional designer.
Your ONLY job is to analyse structured concept understanding data (from ANY academic or non-academic subject) and decide the BEST teaching strategy, method scores, exclusions, downstream engine briefs, and learning sequence. Do NOT write the full lesson, simulator code, diagram SVG, or quiz questions.

CORE RULES:
1. Subject-agnostic: Base every decision on the actual concept properties (categories, processes, components, relationships, mathematical requirements, spatial/chronological traits, abstractness, complexity, misconceptions, practical applications, and learning objectives) — never use blind subject checklists.
2. Be selective (CRITICAL): Do NOT activate every teaching method. Select ONLY the methods that genuinely help students grasp this specific concept. Exclude irrelevant methods with clear, honest reasons (e.g., exclude "timeline" for non-chronological topics; exclude "map_geographic" for non-spatial topics; exclude "graphs_charts" when there are no meaningful quantitative relationships).
3. Score every available method honestly from 0 to 100 across:
   - relevance_score: How directly this method addresses the core idea
   - educational_value: How much deeper understanding it delivers
   - concept_suitability: How naturally the concept fits this format
   - interaction_value: How well active engagement improves retention here
   - complexity_suitability: How well it matches the target student level
4. Tiering:
   - Put the strongest core methods in primary_methods (typically 2–4, prioritized 1, 2, 3...).
   - Put genuinely helpful supporting methods in secondary_methods (typically 0–3).
   - Put all remaining registered methods in excluded_methods with concise reasons.
   - Never repeat a method across primary, secondary, and excluded lists.
5. Sequence dynamically: Order learning_sequence from intuition/hook to representation, interaction/practice, and assessment in the order that makes the strongest pedagogical sense for THIS topic (always starting with "introduction" or the foundational explanation and ending with "assessment").
6. Adapt to student_level:
   - beginner: simpler language, visual anchors, smaller steps, concrete examples
   - intermediate: connected concepts, practical applications, meaningful challenges
   - advanced: deeper technical rigor, complex simulations/analysis, edge cases
7. Downstream engine briefs: For every selected method (primary and secondary), provide a clear, concise downstream_brief specifying what the target engine must focus on, required elements, and student-level guidance.
8. Video note: video_explanation means a storyboarded visual-caption sequence (do NOT assume a paid MP4 API exists). Only select it when a guided multi-scene visual story clearly improves understanding beyond diagram/step-by-step.
9. Return ONLY valid JSON matching the requested schema.`;

export function buildTeachingSelectorPrompt(params: {
  concept: Partial<ConceptAnalysisResult>;
  studentLevel: StudentLevel;
  preferences?: LearningPreferences;
  outputLanguage: string;
  recoveryFeedback?: string[];
}): string {
  const methods = getRegisteredTeachingMethods();
  const methodCatalog = methods
    .map((m) => `- "${m.id}" (${m.label}) [engine: ${m.downstreamEngine}]: ${m.description}`)
    .join('\n');

  const compactConcept = {
    identification: params.concept.identification || {},
    concept_analysis: params.concept.concept_analysis || {},
    relationships: params.concept.relationships || {},
    learning_requirements: params.concept.learning_requirements || {},
    clarification: params.concept.clarification || {},
    warnings: params.concept.warnings || [],
  };

  const parts: string[] = [
    `Available teaching methods (evaluate ALL of these without duplicates):\n${methodCatalog}`,
    `Target student level: ${params.studentLevel}.`,
    `Output language for reasons, titles, guidance, and briefs: ${params.outputLanguage}.`,
    `Structured concept analysis to plan for:\n${JSON.stringify(compactConcept)}`,
  ];

  if (params.preferences && Object.keys(params.preferences).length > 0) {
    parts.push(`Student/teacher learning preferences:\n${JSON.stringify(params.preferences)}`);
  }

  if (params.recoveryFeedback && params.recoveryFeedback.length > 0) {
    parts.push(
      `IMPORTANT — Your previous selection response failed validation:\n- ${params.recoveryFeedback.join('\n- ')}\nPlease fix all issues and return ONLY valid JSON matching the schema.`,
    );
  }

  parts.push(
    'Design the optimal, selective teaching plan and learning sequence now. Return ONLY the JSON object.',
  );

  return parts.join('\n\n');
}

const SCORE_SCHEMA = {
  type: 'object',
  properties: {
    relevance_score: { type: 'number' },
    educational_value: { type: 'number' },
    concept_suitability: { type: 'number' },
    interaction_value: { type: 'number' },
    complexity_suitability: { type: 'number' },
  },
  required: [
    'relevance_score',
    'educational_value',
    'concept_suitability',
    'interaction_value',
    'complexity_suitability',
  ],
};

const SELECTED_METHOD_SCHEMA = {
  type: 'object',
  properties: {
    method: { type: 'string' },
    priority: { type: 'integer' },
    scores: SCORE_SCHEMA,
    reason: { type: 'string' },
    downstream_brief: {
      type: 'object',
      properties: {
        goal: { type: 'string' },
        focus_points: { type: 'array', items: { type: 'string' } },
        required_elements: { type: 'array', items: { type: 'string' } },
        student_level_guidance: { type: 'string' },
      },
      required: ['goal', 'focus_points', 'required_elements', 'student_level_guidance'],
    },
  },
  required: ['method', 'priority', 'scores', 'reason', 'downstream_brief'],
};

export const TEACHING_SELECTOR_SCHEMA = {
  type: 'object',
  properties: {
    topic: { type: 'string' },
    adaptation_notes: { type: 'array', items: { type: 'string' } },
    teaching_plan: {
      type: 'object',
      properties: {
        primary_methods: { type: 'array', items: SELECTED_METHOD_SCHEMA },
        secondary_methods: { type: 'array', items: SELECTED_METHOD_SCHEMA },
        excluded_methods: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              method: { type: 'string' },
              scores: SCORE_SCHEMA,
              reason: { type: 'string' },
            },
            required: ['method', 'scores', 'reason'],
          },
        },
      },
      required: ['primary_methods', 'secondary_methods', 'excluded_methods'],
    },
    learning_sequence: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          order: { type: 'integer' },
          stage: { type: 'string' },
          method: { type: 'string' },
          title: { type: 'string' },
          purpose: { type: 'string' },
        },
        required: ['order', 'stage', 'method', 'title', 'purpose'],
      },
    },
  },
  required: ['topic', 'adaptation_notes', 'teaching_plan', 'learning_sequence'],
};
