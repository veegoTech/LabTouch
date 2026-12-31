/**
 * LabTouch — Universal Step-by-Step & Animation Planning Prompt & Schema
 * ONE reusable, subject-agnostic prompt converting any sequential concept
 * into accurate ordered steps, changing variable states, transitions, and
 * diagram-synchronisation highlights.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type VisualSpec } from '../visual/types.js';

export const SEQUENCE_SYSTEM_INSTRUCTION = `You are LabTouch Sequence & Animation Planner, an expert universal educator.
Your job is to convert ANY suitable educational topic into a clear, accurate, step-by-step learning sequence with meaningful visual transitions and changing variable states.

RULES:
1. Decide honestly:
   - Set "sequence_necessary": false ONLY if the topic is a single static fact/definition with no meaningful progression.
   - Set "animation_useful": true when movement, changing values, or transformation between steps clearly helps understanding.
2. Choose the RIGHT number of steps (typically 4–8 steps). Never split a simple idea into artificial filler steps.
3. For every step:
   - "step_number": sequential 1, 2, 3...
   - "title": crisp stage title.
   - "explanation": clear 1–3 sentences suited to student_level.
   - "state": key-value object of changing values/variables when applicable (e.g., {"i": 1, "sum": 1} for loops; {"x": 2, "y": -1} for maths; {"water": "liquid"} for water cycle; {} if none apply).
   - "active_code_or_formula": exact line of code or formula active on this step (null if inapplicable).
   - "visual_state": {"stage_index": step number, "phase": short label, "motion_hint": subtle movement cue}.
   - "highlighted_components": list of component IDs from the attached visual_spec (ONLY use IDs that actually exist in the supplied visual_spec; [] if none supplied).
   - "transition": {"effect": "fade"|"slide"|"pulse"|"highlight"|"step"|"none", "duration_ms": 300–900, "auto_advance_ms": 2500–6000, "description": brief transition cue}.
   - "student_takeaway": 1 concise sentence summarizing what to remember from this step.
   - "checkpoint": optional quick question+answer between steps (null if not needed).
4. Factual accuracy: Never invent dates, formulas, code execution results, or variable traces. Verify intermediate math/loop values carefully!
5. Bilingual support: Write primary title/explanation/takeaway in the requested output language. Provide optional title_i18n/explanation_i18n with "en" and "ta" when helpful so students can switch languages smoothly. Keep code, formulas, and units exact.
6. Return ONLY valid JSON matching the schema.`;

export function buildSequencePrompt(params: {
  topicText: string;
  concept?: Partial<ConceptAnalysisResult>;
  teachingPlan?: Partial<TeachingSelectionResult>;
  explanation?: Partial<ExplanationResult>;
  visual?: Partial<VisualSpec>;
  studentLevel: StudentLevel;
  outputLanguage: string;
  recoveryFeedback?: string[];
}): string {
  const parts: string[] = [
    `Topic / request:\n${params.topicText}`,
    `Student level: ${params.studentLevel}.`,
    `Output language: ${params.outputLanguage}.`,
  ];

  if (params.concept) {
    parts.push(
      `Concept summary:\n${JSON.stringify({
        subject: params.concept.identification?.subject,
        topic: params.concept.identification?.topic,
        categories: params.concept.identification?.concept_categories,
        core_idea: params.concept.concept_analysis?.core_idea,
        process: params.concept.concept_analysis?.process,
        rules: params.concept.concept_analysis?.rules_or_principles,
      })}`,
    );
  }

  if (params.explanation?.explanation?.step_by_step?.length) {
    parts.push(
      `Existing explanation steps:\n${JSON.stringify(params.explanation.explanation.step_by_step)}`,
    );
  }

  if (params.visual?.components?.length) {
    const ids = params.visual.components.map((c) => `${c.id} (${c.label})`).join(', ');
    parts.push(
      `Attached visual_spec type="${params.visual.visual_type}" components: ${ids}. Set highlighted_components using ONLY these exact IDs.`,
    );
  }

  if (params.teachingPlan?.learning_sequence?.length) {
    parts.push(
      `Teaching sequence focus: ${params.teachingPlan.learning_sequence.map((s) => s.method).join(' → ')}`,
    );
  }

  if (params.recoveryFeedback?.length) {
    parts.push(
      `IMPORTANT — Previous JSON failed validation:\n- ${params.recoveryFeedback.join('\n- ')}\nFix every issue and return strictly valid JSON.`,
    );
  }

  parts.push('Build the structured step-by-step animation sequence now. Return ONLY valid JSON.');
  return parts.join('\n\n');
}

export const LEARNING_SEQUENCE_SCHEMA = {
  type: 'object',
  properties: {
    sequence_necessary: { type: 'boolean' },
    necessity_reason: { type: 'string' },
    animation_useful: { type: 'boolean' },
    topic: { type: 'string' },
    subject: { type: ['string', 'null'] },
    sequence_type: { type: 'string' },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          step_number: { type: 'integer' },
          title: { type: 'string' },
          title_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
          explanation: { type: 'string' },
          explanation_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
          state: { type: 'object' },
          active_code_or_formula: { type: ['string', 'null'] },
          visual_state: {
            type: 'object',
            properties: {
              stage_index: { type: ['integer', 'null'] },
              phase: { type: ['string', 'null'] },
              motion_hint: { type: ['string', 'null'] },
            },
          },
          highlighted_components: { type: 'array', items: { type: 'string' } },
          transition: {
            type: 'object',
            properties: {
              effect: { type: 'string', enum: ['fade', 'slide', 'pulse', 'highlight', 'step', 'none'] },
              duration_ms: { type: 'integer' },
              auto_advance_ms: { type: 'integer' },
              description: { type: ['string', 'null'] },
            },
          },
          student_takeaway: { type: ['string', 'null'] },
          checkpoint: {
            type: ['object', 'null'],
            properties: {
              question: { type: 'string' },
              answer: { type: 'string' },
            },
            required: ['question', 'answer'],
          },
        },
        required: ['step_number', 'title', 'explanation'],
      },
    },
  },
  required: ['sequence_necessary', 'necessity_reason', 'animation_useful', 'topic', 'sequence_type', 'steps'],
};
