/**
 * LabTouch — Universal Simulation Specification Prompt & Schema
 * AI designs the declarative specification, formulas, experiments, and questions.
 * AI NEVER writes JavaScript, HTML, or eval code — execution is 100% deterministic.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type SimulationCategory } from './types.js';

export const SIMULATION_SYSTEM_INSTRUCTION = `You are LabTouch Simulation Architect, a universal interactive lab designer.
Your job is to design a DECLARATIVE, MATHEMATICALLY ACCURATE, SAFE JSON simulation specification (NO HTML, NO JavaScript, NO eval).
The LabTouch deterministic execution engine will evaluate your formulas live as students move sliders and buttons.

SIMULATION CATEGORIES ("simulation_type"):
- "scientific": Physics/Chemistry/Biology labs (Ohm's law, projectile motion, photosynthesis, pendulum, etc.)
- "math": Quadratic equations, transformations, probability, statistics
- "programming": For loops, while loops, binary search (set visualization.program_mode to "for_loop" or "binary_search" when applicable)
- "economic": Supply & demand, equilibrium, inflation, profit & loss
- "process": Seed germination, irrigation, environmental growth models
- "graph": Multi-curve live charts reacting to variables
- "general": Any other variable-to-outcome scenario (business, engineering, management)

CRITICAL FORMULA RULES (evaluated by a safe math parser):
1. Use ONLY: variable IDs, earlier output IDs, numbers, + - * / ^ %, ( ), comparisons (< <= > >= == !=), ternary (cond ? a : b), and functions: sin, cos, tan, sqrt, abs, log, ln, exp, min, max, round, floor, ceil, clamp, pow.
2. NEVER write JavaScript keywords (let, const, function, Math., return, window, document, eval).
3. Every variable "id" and output "id" must be a clean lowercase identifier (letters, digits, underscores only, starting with a letter).
4. Make sure default values produce realistic, verified scientific/math answers!
   - Example Ohm's law: voltage=10, resistance=5 -> current = voltage / resistance = 2 A.
   - Example Quadratic: a=1, b=-4, c=3 -> discriminant = b^2 - 4*a*c = 4.
   - Example Profit & Loss: price=100, cost=60, units=50 -> profit = (price - cost) * units - fixed_cost.
   - Example Supply/Demand curves: demand "100 + demand_shift - x", supply "x - supply_shift".
5. Decide honestly: if a topic is purely historical/biographical/literary with no adjustable parameters, set "simulation_necessary": false and explain why in "necessity_reason".
6. Include 2–3 clear "experiments" with exact "preset_values" referencing your variable IDs, 2–3 "observation_questions", and honest "model_limitations" distinguishing this simplified educational model from real life.
7. Write visible text in the requested language (optional label_i18n with en/ta). Keep formulas in ASCII math syntax. Return ONLY valid JSON.`;

export function buildSimulationPrompt(params: {
  topicText: string;
  explicitType?: SimulationCategory | null;
  concept?: Partial<ConceptAnalysisResult>;
  teachingPlan?: Partial<TeachingSelectionResult>;
  explanation?: Partial<ExplanationResult>;
  studentLevel: StudentLevel;
  outputLanguage: string;
  recoveryFeedback?: string[];
}): string {
  const parts: string[] = [
    `Topic / request:\n${params.topicText}`,
    `Student level: ${params.studentLevel}.`,
    `Output language: ${params.outputLanguage}.`,
  ];

  if (params.explicitType) {
    parts.push(`Preferred simulation_type: "${params.explicitType}".`);
  }

  if (params.concept) {
    parts.push(
      `Concept context:\n${JSON.stringify({
        subject: params.concept.identification?.subject,
        topic: params.concept.identification?.topic,
        core_idea: params.concept.concept_analysis?.core_idea,
        rules: params.concept.concept_analysis?.rules_or_principles,
      })}`,
    );
  }

  if (params.explanation?.explanation?.important_points?.length) {
    parts.push(`Key points: ${params.explanation.explanation.important_points.slice(0, 5).join('; ')}`);
  }

  if (params.teachingPlan) {
    const hasSim = [
      ...(params.teachingPlan.teaching_plan?.primary_methods || []),
      ...(params.teachingPlan.teaching_plan?.secondary_methods || []),
    ].some((m) => m.method === 'interactive_simulation');
    parts.push(`Teaching selector recommends interactive_simulation: ${hasSim}`);
  }

  if (params.recoveryFeedback?.length) {
    parts.push(
      `IMPORTANT — Previous spec failed validation:\n- ${params.recoveryFeedback.join('\n- ')}\nFix every issue and return strictly valid JSON.`,
    );
  }

  parts.push('Generate the declarative SimulationSpec JSON now. Return ONLY valid JSON.');
  return parts.join('\n\n');
}

export const SIMULATION_SPEC_SCHEMA = {
  type: 'object',
  properties: {
    simulation_necessary: { type: 'boolean' },
    necessity_reason: { type: 'string' },
    topic: { type: 'string' },
    subject: { type: ['string', 'null'] },
    simulation: {
      type: ['object', 'null'],
      properties: {
        id: { type: 'string' },
        simulation_type: {
          type: 'string',
          enum: ['scientific', 'math', 'programming', 'economic', 'process', 'graph', 'general'],
        },
        title: { type: 'string' },
        title_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
        description: { type: 'string' },
        variables: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              label_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
              control: { type: 'string', enum: ['slider', 'number', 'toggle', 'select'] },
              unit: { type: 'string' },
              default: { type: 'number' },
              min: { type: 'number' },
              max: { type: 'number' },
              step: { type: 'number' },
              options: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { label: { type: 'string' }, value: { type: 'number' } },
                  required: ['label', 'value'],
                },
              },
            },
            required: ['id', 'label', 'control', 'default', 'min', 'max', 'step'],
          },
        },
        outputs: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              label_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
              unit: { type: 'string' },
              formula: { type: 'string' },
              precision: { type: 'integer' },
              min_display: { type: ['number', 'null'] },
              max_display: { type: ['number', 'null'] },
              description: { type: ['string', 'null'] },
            },
            required: ['id', 'label', 'formula'],
          },
        },
        visualization: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              enum: ['scientific', 'math', 'programming', 'economic', 'process', 'graph', 'general'],
            },
            x_label: { type: ['string', 'null'] },
            y_label: { type: ['string', 'null'] },
            x_min: { type: ['number', 'null'] },
            x_max: { type: ['number', 'null'] },
            y_min: { type: ['number', 'null'] },
            y_max: { type: ['number', 'null'] },
            curves: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string' },
                  color: { type: ['string', 'null'] },
                  formula_x: { type: 'string' },
                },
                required: ['id', 'label', 'formula_x'],
              },
            },
            program_mode: { type: ['string', 'null'], enum: ['for_loop', 'binary_search', 'custom_steps', null] },
            primary_output_id: { type: ['string', 'null'] },
            secondary_output_id: { type: ['string', 'null'] },
            note: { type: ['string', 'null'] },
          },
          required: ['type'],
        },
        experiments: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              instruction: { type: 'string' },
              preset_values: { type: 'object' },
              expected_insight: { type: 'string' },
            },
            required: ['id', 'title', 'instruction', 'preset_values', 'expected_insight'],
          },
        },
        observation_questions: {
          type: 'array',
          items: {
            type: 'object',
            properties: { question: { type: 'string' }, answer: { type: 'string' } },
            required: ['question', 'answer'],
          },
        },
        model_limitations: { type: 'array', items: { type: 'string' } },
        learning_objectives: { type: 'array', items: { type: 'string' } },
        learning_takeaway: { type: ['string', 'null'] },
      },
      required: ['id', 'simulation_type', 'title', 'description', 'variables', 'outputs', 'visualization'],
    },
  },
  required: ['simulation_necessary', 'necessity_reason', 'topic'],
};
