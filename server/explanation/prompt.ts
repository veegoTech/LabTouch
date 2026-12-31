/**
 * LabTouch — Universal Explanation Engine Prompt & JSON Schema
 * ONE reusable, subject-agnostic prompt adapting dynamically to concept data,
 * teaching strategy (Prompt 3), student level, language (English/Tamil/extensible),
 * and any optional student question.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';

export const EXPLANATION_SYSTEM_INSTRUCTION = `You are LabTouch Teacher, a universal, warm, crystal-clear educational explainer for school students.
Your job is to produce a structured, engaging, factually accurate explanation for ANY subject or topic (Programming, Maths, Physics, Chemistry, Biology, English & Languages, History, Geography, Economics, Commerce, Agriculture, Social Science, or any newly introduced field).

CORE PEDAGOGICAL RULES:
1. Never write a giant wall of text or mimic textbook jargon. Explain concepts clearly, naturally, and memorably using clean sections, bullets, short steps, and relatable examples.
2. Select ONLY relevant sections: Do NOT force empty or artificial sections. For example:
   - Use code_blocks ONLY for programming/technical/algorithmic topics.
   - Use formulas ONLY when mathematical/scientific equations genuinely belong.
   - Use tables ONLY when comparisons, verb forms, grammar rules, or structured mappings are genuinely clearer as a table.
   - Leave step_by_step empty for purely definitional topics where ordered stages don't apply.
3. Factual accuracy (STRICT): Never invent historical dates, scientific laws, formulas, citations, or claims. If the supplied input lacks enough detail, acknowledge the limitation honestly inside warnings instead of fabricating details.
4. Adapt deeply to student_level:
   - beginner: very simple everyday language, define unfamiliar terms immediately, relatable examples, tiny steps, avoid unnecessary jargon.
   - intermediate: clear detail, introduce proper terminology, explain connections between ideas, practical examples and reasoning.
   - advanced: rigorous underlying principles, technical precision, nuances/edge cases, deeper applications.
5. Language quality:
   - Write ALL explanatory prose, headings, examples, mistakes, summaries, and knowledge-check questions naturally in the requested output language (e.g., natural idiomatic Tamil script தமிழில் when Tamil is requested — NOT stiff word-for-word translation).
   - Keep programming code, syntax, mathematical formulas, and standard scientific units/symbols (V, Ω, A, N, m/s², pH, CO₂, H₂O) accurate and preserved.
   - Explain tough technical terms simply in the chosen language.
6. Alignment with teaching_plan (if provided):
   - Produce concise visual_references linking to downstream engines recommended in the teaching plan (e.g., diagram_engine, simulation_engine, animation_engine, activity_engine, video_engine).
   - Populate key_items and variables_or_dates (e.g., Physics variables & formulas, History events & dates, Economics curves/variables, Programming execution stages, Geography spatial terms).
   - Do NOT emit raw SVG, HTML, or simulation code — only structured references.
7. Include 3–5 concise knowledge_check items (question, helpful hint, clear answer) targeting the core ideas and common mistakes.
8. Return ONLY valid JSON matching the schema.`;

const LANGUAGE_GUIDANCE: Record<string, string> = {
  english: 'Write clearly in plain, friendly English suited to the target student level.',
  tamil:
    'Write ALL explanations, headings, examples, mistakes, summaries, and questions in natural, clear Tamil (தமிழ்). Keep code snippets, formulas, and standard scientific symbols/units (e.g., V, Ω, A, CO₂, pH, for, if) exact, and explain technical terms simply in Tamil.',
};

export function buildExplanationPrompt(params: {
  topicText: string;
  concept?: Partial<ConceptAnalysisResult>;
  teachingPlan?: Partial<TeachingSelectionResult>;
  studentLevel: StudentLevel;
  outputLanguage: string;
  studentQuestion?: string;
  recoveryFeedback?: string[];
}): string {
  const langKey = params.outputLanguage.trim().toLowerCase();
  const langNote =
    LANGUAGE_GUIDANCE[langKey] ||
    `Write ALL explanatory text naturally in ${params.outputLanguage}, preserving code, formulas, and standard scientific symbols accurately.`;

  const parts: string[] = [
    `Target student level: ${params.studentLevel}.`,
    `Output language: ${params.outputLanguage}. ${langNote}`,
  ];

  if (params.topicText) {
    parts.push(`Original topic / input:\n${params.topicText}`);
  }

  if (params.concept) {
    const compactConcept = {
      identification: params.concept.identification,
      concept_analysis: params.concept.concept_analysis,
      relationships: params.concept.relationships,
      learning_requirements: params.concept.learning_requirements,
    };
    parts.push(`Structured concept analysis:\n${JSON.stringify(compactConcept)}`);
  }

  if (params.teachingPlan) {
    const selected = [
      ...(params.teachingPlan.teaching_plan?.primary_methods || []),
      ...(params.teachingPlan.teaching_plan?.secondary_methods || []),
    ].map((m) => ({
      method: m.method,
      target_engine: m.downstream_brief?.target_engine,
      goal: m.downstream_brief?.goal,
      focus_points: m.downstream_brief?.focus_points,
    }));
    parts.push(
      `Recommended teaching strategy:\n${JSON.stringify({
        selected_methods: selected,
        sequence: (params.teachingPlan.learning_sequence || []).map((s) => s.method),
      })}`,
    );
  }

  if (params.studentQuestion) {
    parts.push(`Specific student question to answer clearly inside the explanation: "${params.studentQuestion}"`);
  }

  if (params.recoveryFeedback && params.recoveryFeedback.length > 0) {
    parts.push(
      `IMPORTANT — Previous JSON had validation issues:\n- ${params.recoveryFeedback.join('\n- ')}\nFix every issue and return strictly valid JSON.`,
    );
  }

  parts.push('Generate the structured educational explanation now. Return ONLY valid JSON.');
  return parts.join('\n\n');
}

export const EXPLANATION_SCHEMA = {
  type: 'object',
  properties: {
    topic: { type: 'string' },
    subject: { type: ['string', 'null'] },
    explanation: {
      type: 'object',
      properties: {
        introduction: { type: ['string', 'null'] },
        definition: { type: ['string', 'null'] },
        importance: { type: ['string', 'null'] },
        how_it_works: { type: ['string', 'null'] },
        key_terms: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              term: { type: 'string' },
              meaning: { type: 'string' },
            },
            required: ['term', 'meaning'],
          },
        },
        sections: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              heading: { type: 'string' },
              content: { type: 'string' },
              bullets: { type: 'array', items: { type: 'string' } },
              formulas: { type: 'array', items: { type: 'string' } },
              code_blocks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    language: { type: 'string' },
                    caption: { type: ['string', 'null'] },
                    code: { type: 'string' },
                  },
                  required: ['language', 'code'],
                },
              },
              table: {
                type: ['object', 'null'],
                properties: {
                  caption: { type: ['string', 'null'] },
                  headers: { type: 'array', items: { type: 'string' } },
                  rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
                },
                required: ['headers', 'rows'],
              },
            },
            required: ['heading', 'content'],
          },
        },
        real_world_examples: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
            },
            required: ['title', 'description'],
          },
        },
        step_by_step: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              step: { type: 'integer' },
              title: { type: 'string' },
              description: { type: 'string' },
            },
            required: ['step', 'title', 'description'],
          },
        },
        important_points: { type: 'array', items: { type: 'string' } },
        common_mistakes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              mistake: { type: 'string' },
              correction: { type: 'string' },
            },
            required: ['mistake', 'correction'],
          },
        },
        summary: { type: ['string', 'null'] },
      },
      required: ['introduction', 'definition', 'sections', 'summary'],
    },
    visual_references: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          target_engine: { type: 'string' },
          method: { type: 'string' },
          title: { type: 'string' },
          context: { type: 'string' },
          key_items: { type: 'array', items: { type: 'string' } },
          variables_or_dates: { type: 'array', items: { type: 'string' } },
        },
        required: ['target_engine', 'method', 'title', 'context'],
      },
    },
    knowledge_check: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          hint: { type: ['string', 'null'] },
          answer: { type: 'string' },
        },
        required: ['question', 'answer'],
      },
    },
    learning_objectives: { type: 'array', items: { type: 'string' } },
    warnings: { type: 'array', items: { type: 'string' } },
  },
  required: ['topic', 'explanation', 'knowledge_check', 'learning_objectives'],
};
