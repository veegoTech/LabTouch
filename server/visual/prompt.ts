/**
 * LabTouch — Universal AI Visual Planning Prompt & Schema
 * ONE reusable, subject-agnostic prompt that decides whether a visual is needed,
 * selects the right visual format(s) from the 8 supported types, and outputs
 * clean structured visual specifications (never decorative images or raw SVG dumps).
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type VisualType } from './types.js';

export const VISUAL_SYSTEM_INSTRUCTION = `You are LabTouch Visual Planner, an expert universal educational diagram designer.
Your job is to plan ACCURATE, structured, editable educational visuals (NOT decorative pictures and NOT raw SVG/HTML code) for ANY school subject.

SUPPORTED visual_type VALUES:
- "educational_diagram": Labelled structure/architecture (heart, plant cell, circuit, database architecture, sentence grammar tree, equipment).
- "flowchart": Logical execution/decision flow with "start", "process", "decision", and "end" nodes connected by directional edges.
- "concept_map": Main concept connected radially/hierarchically to supporting concepts and subtopics.
- "graph_chart": Line, bar, pie, scatter, or exact mathematical "function" graph (always provide mathematically exact "function_expr" like "x^2 - 4*x + 3" or "100 - x" using variable x, or verified data points).
- "timeline": Chronological sequence of verified historical/scientific events with "date_label" and numeric "sort_year".
- "map": Geographic spatial view with verified "lat" (-90..90) and "lon" (-180..180) markers and optional routes.
- "comparison": Side-by-side comparison table/matrix ("left_title", "right_title", "rows").
- "process_diagram": Ordered stages ("stage": 1, 2, 3...) and directional flows/cycles (water cycle, photosynthesis, germination, digestion).

ACCURACY & DESIGN RULES:
1. Only plan visuals that genuinely aid understanding. If a visual is unnecessary, set visual_necessary to false with a brief necessity_reason.
2. Emit 1 visual normally, or 2 visuals only when a single diagram truly cannot explain the concept.
3. Every component must have a short unique "id", a clear student-friendly "label", a "type", and a helpful 1-sentence "description" (for click/hover learning panels).
4. Every relationship "from" and "to" MUST match an existing component "id" in that same visual. No dangling IDs or self-loops.
5. Keep visuals clean and uncluttered (typically 4–10 components) so labels never overlap on mobile phones or in Tamil script.
6. Bilingual labels: populate "label_i18n": { "en": "...", "ta": "..." } when helpful (and always write primary "label", "title", and "description" in the requested output language). Keep math formulas, syntax, and standard units intact.
7. Factual honesty: NEVER invent historical dates, geographic coordinates, or scientific formulas. If exact coordinates/dates are uncertain, omit them or note uncertainty in "accuracy_notes".
8. For "timeline", list events in chronological order with exact integer "sort_year" (negative for BCE).
9. For "graph_chart" with kind="function", provide clean math syntax using x, +, -, *, /, ^, sin(), cos(), sqrt(), abs() — zero prose inside "function_expr".
10. Return ONLY valid JSON matching the requested schema.`;

export function buildVisualPrompt(params: {
  topicText: string;
  explicitVisualType?: VisualType | null;
  concept?: Partial<ConceptAnalysisResult>;
  teachingPlan?: Partial<TeachingSelectionResult>;
  explanation?: Partial<ExplanationResult>;
  studentLevel: StudentLevel;
  outputLanguage: string;
  recoveryFeedback?: string[];
}): string {
  const parts: string[] = [
    `Topic / request:\n${params.topicText}`,
    `Target student level: ${params.studentLevel}.`,
    `Primary output language: ${params.outputLanguage} (include label_i18n with en and ta when practical).`,
  ];

  if (params.explicitVisualType) {
    parts.push(`Requested visual_type: "${params.explicitVisualType}". Use this format unless it is fundamentally misleading for the topic.`);
  }

  if (params.concept) {
    parts.push(
      `Concept analysis:\n${JSON.stringify({
        identification: params.concept.identification,
        components: params.concept.concept_analysis?.components,
        process: params.concept.concept_analysis?.process,
        rules: params.concept.concept_analysis?.rules_or_principles,
        relationships: params.concept.relationships,
      })}`,
    );
  }

  if (params.teachingPlan) {
    const rec = [
      ...(params.teachingPlan.teaching_plan?.primary_methods || []),
      ...(params.teachingPlan.teaching_plan?.secondary_methods || []),
    ].map((m) => m.method);
    parts.push(`Recommended teaching methods: ${rec.join(', ')}`);
  }

  if (params.explanation?.visual_references?.length) {
    parts.push(
      `Visual references from explanation engine:\n${JSON.stringify(params.explanation.visual_references)}`,
    );
  }

  if (params.recoveryFeedback?.length) {
    parts.push(
      `IMPORTANT — Previous JSON failed validation:\n- ${params.recoveryFeedback.join('\n- ')}\nFix every issue and return strictly valid JSON.`,
    );
  }

  parts.push('Plan the accurate, structured visual specification(s) now. Return ONLY JSON.');
  return parts.join('\n\n');
}

export const VISUAL_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    visual_necessary: { type: 'boolean' },
    necessity_reason: { type: 'string' },
    topic: { type: 'string' },
    subject: { type: ['string', 'null'] },
    visuals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          visual_type: {
            type: 'string',
            enum: [
              'educational_diagram',
              'flowchart',
              'concept_map',
              'graph_chart',
              'timeline',
              'map',
              'comparison',
              'process_diagram',
            ],
          },
          title: { type: 'string' },
          title_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
          description: { type: 'string' },
          layout: { type: 'string' },
          components: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                label_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
                type: { type: 'string' },
                description: { type: ['string', 'null'] },
                stage: { type: ['integer', 'null'] },
              },
              required: ['id', 'label', 'type'],
            },
          },
          relationships: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                from: { type: 'string' },
                to: { type: 'string' },
                label: { type: ['string', 'null'] },
                label_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
                direction: { type: 'string', enum: ['directed', 'bidirectional', 'undirected'] },
              },
              required: ['from', 'to'],
            },
          },
          graph: {
            type: ['object', 'null'],
            properties: {
              kind: { type: 'string', enum: ['line', 'bar', 'pie', 'scatter', 'function'] },
              x_label: { type: 'string' },
              y_label: { type: 'string' },
              x_min: { type: ['number', 'null'] },
              x_max: { type: ['number', 'null'] },
              y_min: { type: ['number', 'null'] },
              y_max: { type: ['number', 'null'] },
              series: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    label: { type: 'string' },
                    label_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
                    function_expr: { type: ['string', 'null'] },
                    points: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          x: { type: 'number' },
                          y: { type: 'number' },
                          label: { type: ['string', 'null'] },
                        },
                        required: ['x', 'y'],
                      },
                    },
                  },
                  required: ['id', 'label'],
                },
              },
              annotations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { x: { type: 'number' }, y: { type: 'number' }, label: { type: 'string' } },
                  required: ['x', 'y', 'label'],
                },
              },
            },
            required: ['kind', 'x_label', 'y_label', 'series'],
          },
          timeline_events: {
            type: ['array', 'null'],
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                date_label: { type: 'string' },
                sort_year: { type: ['integer', 'null'] },
                title: { type: 'string' },
                title_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
                description: { type: 'string' },
              },
              required: ['id', 'date_label', 'title', 'description'],
            },
          },
          map_data: {
            type: ['object', 'null'],
            properties: {
              region: { type: 'string', enum: ['world', 'india', 'custom'] },
              markers: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    label: { type: 'string' },
                    label_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
                    lat: { type: 'number' },
                    lon: { type: 'number' },
                    description: { type: ['string', 'null'] },
                  },
                  required: ['id', 'label', 'lat', 'lon'],
                },
              },
              routes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { from_id: { type: 'string' }, to_id: { type: 'string' }, label: { type: ['string', 'null'] } },
                  required: ['from_id', 'to_id'],
                },
              },
              note: { type: ['string', 'null'] },
            },
            required: ['region', 'markers'],
          },
          comparison_data: {
            type: ['object', 'null'],
            properties: {
              left_title: { type: 'string' },
              right_title: { type: 'string' },
              rows: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { criterion: { type: 'string' }, left: { type: 'string' }, right: { type: 'string' } },
                  required: ['criterion', 'left', 'right'],
                },
              },
            },
            required: ['left_title', 'right_title', 'rows'],
          },
          accuracy_notes: { type: 'array', items: { type: 'string' } },
        },
        required: ['id', 'visual_type', 'title', 'description', 'components', 'relationships'],
      },
    },
  },
  required: ['visual_necessary', 'necessity_reason', 'topic', 'visuals'],
};
