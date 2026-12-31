/**
 * LabTouch — Universal Activity Generation Prompt & Compact Schema
 * Selects only educationally relevant activity types for the given topic.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type LearningSequenceResult } from '../sequence/types.js';
import { type SimulationSpec } from '../simulation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type VisualSpec } from '../visual/types.js';
import { type ActivityType } from './types.js';

export const ACTIVITY_SYSTEM_INSTRUCTION = `You are LabTouch Activity Designer, a universal educational practice creator for school students.
Generate a focused set of 3 to 5 varied, accurate, interactive learning activities in JSON matching the schema.

AVAILABLE "activity_type" VALUES (pick ONLY the best fits for the topic — do NOT force every type):
- "mcq_single": 4 options, 1 correct_index (0-3)
- "mcq_multi": 4 options, correct_indices (array of 2+ valid indexes)
- "fill_blank": template_text using {{b1}}, {{b2}} placeholders + blanks[] with id and accepted_answers[]
- "matching": pairs[] with { id, left, right } (3-4 pairs)
- "ordering": items[] (shuffled) + correct_order[] (exact same strings in correct order)
- "drag_drop_classify": categories[] (2-3 buckets) + cards[] with { id, label, correct_category }
- "problem_solving": prompt + optional code_snippet + expected_numeric (with numeric_tolerance) OR accepted_answers[] OR rubric_keywords[]
- "puzzle": logic/pattern/word puzzle with options[] + correct_index OR accepted_answers[]
- "scenario": real-world decision with options[] + valid_option_indices[] (can include multiple valid choices for fair exploratory scoring!)
- "diagram_label": targets[] ({ id, clue, correct_label }) + label_bank[]
- "simulation_challenge": sim_challenge ({ target_output_id, target_label, target_value, tolerance, unit, mini_variables[], formula })

CRITICAL ACCURACY RULES:
1. Double-check every answer key mathematically and factually before writing JSON.
2. For "ordering", correct_order MUST contain the exact same strings as items (just in the right order).
3. For "matching", keep left/right distinct and unambiguous (1-to-1).
4. For "fill_blank", every {{id}} inside template_text must exist in blanks[].
5. Include a clear "hint" (to guide mistakes WITHOUT spoiling the answer), a teaching "explanation", and optional "misconception_note".
6. Respect requested student difficulty ("beginner" | "intermediate" | "advanced") and language ("English" or natural Tamil with ASCII code/formulas/units preserved).
7. Return ONLY valid JSON.`;

export function buildActivityPrompt(params: {
  topicText: string;
  requestedTypes?: ActivityType[];
  count: number;
  studentLevel: StudentLevel;
  outputLanguage: string;
  concept?: Partial<ConceptAnalysisResult>;
  teachingPlan?: Partial<TeachingSelectionResult>;
  explanation?: Partial<ExplanationResult>;
  visual?: Partial<VisualSpec>;
  sequence?: Partial<LearningSequenceResult>;
  simulation?: Partial<SimulationSpec>;
  recoveryFeedback?: string[];
}): string {
  const parts: string[] = [
    `Topic / request:\n${params.topicText}`,
    `Target difficulty: ${params.studentLevel}.`,
    `Language: ${params.outputLanguage}.`,
    `Target activity count: ${params.count} (choose a relevant mix).`,
  ];

  if (params.requestedTypes?.length) {
    parts.push(`Preferred activity_type values: ${params.requestedTypes.join(', ')}.`);
  }

  if (params.concept?.concept_analysis?.core_idea) {
    parts.push(
      `Concept context: subject=${params.concept.identification?.subject || 'General'}, core_idea=${params.concept.concept_analysis.core_idea}`,
    );
  }
  if (params.teachingPlan?.teaching_plan?.primary_methods?.length) {
    parts.push(
      `Recommended teaching methods: ${params.teachingPlan.teaching_plan.primary_methods.map((m) => m.method).join(', ')}`,
    );
  }
  if (params.explanation?.explanation?.important_points?.length) {
    parts.push(`Key points: ${params.explanation.explanation.important_points.slice(0, 4).join('; ')}`);
  }
  if (params.visual?.components?.length) {
    parts.push(
      `Diagram components available for labeling: ${params.visual.components
        .slice(0, 6)
        .map((c) => c.label)
        .join(', ')}`,
    );
  }
  if (params.sequence?.steps?.length) {
    parts.push(
      `Sequence stages available for ordering: ${params.sequence.steps
        .slice(0, 6)
        .map((s) => s.title)
        .join(' -> ')}`,
    );
  }
  if (params.simulation?.outputs?.length) {
    const out = params.simulation.outputs[0];
    parts.push(
      `Simulation available: topic="${params.simulation.title}", output="${out.id}" formula="${out.formula}" (${out.unit}), vars=[${(params.simulation.variables || []).map((v) => `${v.id}:${v.min}-${v.max}`).join(', ')}]`,
    );
  }

  if (params.recoveryFeedback?.length) {
    parts.push(
      `IMPORTANT — Previous JSON failed validation:\n- ${params.recoveryFeedback.join('\n- ')}\nFix every issue and return strictly valid JSON.`,
    );
  }

  parts.push('Generate the ActivityGenerationResult JSON now. Return ONLY valid JSON.');
  return parts.join('\n\n');
}

export const ACTIVITY_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    topic: { type: 'string' },
    subject: { type: ['string', 'null'] },
    selection_reason: { type: 'string' },
    activities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          activity_id: { type: 'string' },
          activity_type: {
            type: 'string',
            enum: [
              'mcq_single',
              'mcq_multi',
              'fill_blank',
              'matching',
              'ordering',
              'drag_drop_classify',
              'problem_solving',
              'puzzle',
              'scenario',
              'diagram_label',
              'simulation_challenge',
            ],
          },
          title: { type: 'string' },
          title_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
          difficulty: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
          instructions: { type: 'string' },
          prompt: { type: 'string' },
          code_snippet: { type: ['string', 'null'] },
          learning_objective: { type: 'string' },
          hint: { type: 'string' },
          explanation: { type: 'string' },
          misconception_note: { type: ['string', 'null'] },
          scoring: {
            type: 'object',
            properties: {
              points: { type: 'integer' },
              allow_partial: { type: 'boolean' },
              allow_retry: { type: 'boolean' },
              exploratory_fair: { type: 'boolean' },
            },
          },
          options: { type: 'array', items: { type: 'string' } },
          correct_index: { type: 'integer' },
          correct_indices: { type: 'array', items: { type: 'integer' } },
          valid_option_indices: { type: 'array', items: { type: 'integer' } },
          template_text: { type: 'string' },
          blanks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                placeholder: { type: 'string' },
                accepted_answers: { type: 'array', items: { type: 'string' } },
                numeric_tolerance: { type: ['number', 'null'] },
              },
              required: ['id', 'accepted_answers'],
            },
          },
          pairs: {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, left: { type: 'string' }, right: { type: 'string' } },
              required: ['id', 'left', 'right'],
            },
          },
          items: { type: 'array', items: { type: 'string' } },
          correct_order: { type: 'array', items: { type: 'string' } },
          categories: { type: 'array', items: { type: 'string' } },
          cards: {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, label: { type: 'string' }, correct_category: { type: 'string' } },
              required: ['id', 'label', 'correct_category'],
            },
          },
          expected_numeric: { type: ['number', 'null'] },
          numeric_tolerance: { type: ['number', 'null'] },
          accepted_answers: { type: 'array', items: { type: 'string' } },
          rubric_keywords: { type: 'array', items: { type: 'string' } },
          verification_formula: { type: ['string', 'null'] },
          verification_vars: { type: ['object', 'null'] },
          targets: {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, clue: { type: 'string' }, correct_label: { type: 'string' } },
              required: ['id', 'clue', 'correct_label'],
            },
          },
          label_bank: { type: 'array', items: { type: 'string' } },
          sim_challenge: {
            type: ['object', 'null'],
            properties: {
              target_output_id: { type: 'string' },
              target_label: { type: 'string' },
              target_value: { type: 'number' },
              tolerance: { type: 'number' },
              unit: { type: 'string' },
              formula: { type: ['string', 'null'] },
              mini_variables: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    label: { type: 'string' },
                    unit: { type: 'string' },
                    min: { type: 'number' },
                    max: { type: 'number' },
                    step: { type: 'number' },
                    default: { type: 'number' },
                  },
                  required: ['id', 'label', 'min', 'max', 'step', 'default'],
                },
              },
            },
            required: ['target_output_id', 'target_label', 'target_value', 'tolerance'],
          },
        },
        required: ['activity_id', 'activity_type', 'title', 'difficulty', 'instructions', 'prompt', 'hint', 'explanation'],
      },
    },
  },
  required: ['topic', 'selection_reason', 'activities'],
};
