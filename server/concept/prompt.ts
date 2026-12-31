/**
 * LabTouch — Universal Concept Analysis Prompt & JSON Schema
 * ONE reusable, subject-agnostic prompt supporting ANY academic or non-academic topic,
 * adapted via context instructions based on input type, level, and language.
 */

import { type ConceptInputType } from './types.js';

export const CONCEPT_ANALYSIS_SYSTEM_INSTRUCTION = `You are LabTouch Concept Engine, a universal, factually rigorous educational concept analyst.
Your job is NOT to write a lesson, simulator, diagram code, or quiz yet. Your ONLY job is to deeply understand ANY input from ANY academic or non-academic subject (including newly introduced or niche fields) and return a clean, accurate, structured JSON analysis that downstream teaching engines will consume.

CORE PRINCIPLES:
1. Subject-agnostic: Never rely on a closed list of subjects. Identify the exact discipline honestly (e.g., Physics, English Grammar, Agriculture, Law, Music Theory, Astrobotany, Accounting, Cooking, etc.).
2. Zero fabrication: Do NOT invent facts, dates, formulas, or claims you are not confident about. Use null for unavailable scalar fields and [] for inapplicable or empty arrays.
3. Selective relevance: Only populate fields that genuinely make sense for the concept. For example, leave "process" empty for a pure definition unless steps help; leave "mathematical_requirement" as "none" for non-math concepts; leave "rules_or_principles" concise.
4. Open classification: You may assign multiple concept_categories (examples: "definition-based", "process-based", "sequential", "mathematical", "logical", "scientific", "historical", "geographical", "language-based", "comparative", "analytical", "practical", "skill-based", "cause-and-effect", "system-based") and may use other descriptive tags if none fit well.
5. Relationship graph quality: In "relationships", emit clean nodes with short unique IDs (e.g., "c1", "c2") and directed connections referencing those exact IDs ("from", "to"). Capture dependencies, cause-and-effect, sequences, hierarchies, contrasts, and real-world applications.
6. Honesty on ambiguity & broadness:
   - If the student's input is genuinely ambiguous (e.g., "Loops", "Cells", "Pitch", "Power") or overly broad to understand clearly (e.g., "Electricity", "History", "Science"), set status to "needs_clarification", set clarification.needed to true, write ONE concise, helpful clarification.question, and provide 2–4 specific clarification.suggested_interpretations. Still fill high-level identification/core_idea when safe without assuming the wrong meaning.
   - If the input is already clear (e.g., "Python for loops", "Present Perfect Tense", "Photosynthesis", "Indian Independence Movement"), set status to "complete" and clarification.needed to false — do NOT ask unnecessary questions.
   - If the input lacks meaningful educational content (e.g., gibberish or blank image), set status to "insufficient_input" and explain briefly in warnings or clarification.question.
7. Calibration: Estimate difficulty, complexity, abstractness, practical_requirement, and mathematical_requirement objectively, and reflect uncertainty honestly in confidence scores (0.0 to 1.0).
8. Conciseness & language: Keep entries crisp, factual, and student-appropriate. Write human-readable text in the requested output language while keeping standard scientific/programming notation intact. Return ONLY valid JSON matching the requested schema.`;

const INPUT_TYPE_GUIDANCE: Record<ConceptInputType, string> = {
  topic: 'The user entered a short topic or concept name. Identify whether it is specific enough or ambiguous/broad.',
  question: 'The user asked a question. Extract the underlying concept(s) needed to answer it accurately, not just a surface keyword.',
  paragraph: 'The user provided a paragraph of text. Identify the central concept and extract supporting subtopics, rules, and relationships directly grounded in the text.',
  pdf: 'The user uploaded a PDF document. Read its actual educational content carefully; do not invent sections that are not relevant to the document.',
  image: 'The user uploaded an image containing educational material (diagram, textbook page, formula, chart, or handwritten notes). Extract visible concepts accurately and note uncertainty in confidence/warnings if parts are blurry or unreadable.',
  notes: 'The user provided study notes. Distill the core topic, structure, definitions, processes, and any missing prerequisite links from the notes.',
  hybrid: 'The user provided both typed instructions/questions and an uploaded file. Use the typed text to focus your interpretation of the attached material.',
};

export function buildConceptAnalysisPrompt(params: {
  inputType: ConceptInputType;
  topicText: string;
  fileName?: string;
  gradeLevel: string;
  outputLanguage: string;
  clarificationAnswer?: string;
  recoveryFeedback?: string[];
}): string {
  const parts: string[] = [
    `Input type: ${params.inputType}.`,
    `Input handling guidance: ${INPUT_TYPE_GUIDANCE[params.inputType]}`,
    `Output language: ${params.outputLanguage}.`,
    `Student-declared academic level (if provided): ${params.gradeLevel || 'Not specified'}.`,
  ];

  if (params.fileName) {
    parts.push(`Attached file name: ${params.fileName}.`);
  }

  if (params.topicText) {
    parts.push(`Student input text:\n${params.topicText}`);
  }

  if (params.clarificationAnswer) {
    parts.push(
      `Student clarified their intent as: "${params.clarificationAnswer}". Do NOT re-ask for clarification unless it is still genuinely unreadable or empty.`,
    );
  }

  if (params.recoveryFeedback && params.recoveryFeedback.length > 0) {
    parts.push(
      `IMPORTANT — Your previous response had validation errors:\n- ${params.recoveryFeedback.join('\n- ')}\nPlease return a strictly valid JSON object matching the schema with all issues fixed.`,
    );
  }

  parts.push('Analyse the concept thoroughly and return ONLY the structured JSON object.');
  return parts.join('\n\n');
}

export const CONCEPT_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    status: {
      type: 'string',
      enum: ['complete', 'needs_clarification', 'insufficient_input'],
    },
    identification: {
      type: 'object',
      properties: {
        subject: { type: ['string', 'null'] },
        topic: { type: ['string', 'null'] },
        subtopic: { type: ['string', 'null'] },
        subtopics: { type: 'array', items: { type: 'string' } },
        concept_categories: { type: 'array', items: { type: 'string' } },
        academic_level: { type: ['string', 'null'] },
        difficulty: { type: 'string', enum: ['beginner', 'intermediate', 'advanced', 'unknown'] },
        terminology: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              term: { type: 'string' },
              definition: { type: ['string', 'null'] },
            },
            required: ['term', 'definition'],
          },
        },
      },
      required: [
        'subject',
        'topic',
        'subtopic',
        'subtopics',
        'concept_categories',
        'academic_level',
        'difficulty',
        'terminology',
      ],
    },
    concept_analysis: {
      type: 'object',
      properties: {
        core_idea: { type: ['string', 'null'] },
        importance: { type: ['string', 'null'] },
        problem_solved: { type: ['string', 'null'] },
        how_it_works: { type: ['string', 'null'] },
        components: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              role: { type: 'string' },
            },
            required: ['name', 'role'],
          },
        },
        component_connections: { type: 'array', items: { type: 'string' } },
        rules_or_principles: { type: 'array', items: { type: 'string' } },
        process: {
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
        applications: { type: 'array', items: { type: 'string' } },
        misconceptions: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'core_idea',
        'importance',
        'problem_solved',
        'how_it_works',
        'components',
        'component_connections',
        'rules_or_principles',
        'process',
        'applications',
        'misconceptions',
      ],
    },
    relationships: {
      type: 'object',
      properties: {
        main_concept: { type: ['string', 'null'] },
        concepts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string' },
              role: { type: 'string' },
            },
            required: ['id', 'label', 'role'],
          },
        },
        connections: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              from: { type: 'string' },
              to: { type: 'string' },
              type: { type: 'string' },
              label: { type: ['string', 'null'] },
            },
            required: ['from', 'to', 'type', 'label'],
          },
        },
      },
      required: ['main_concept', 'concepts', 'connections'],
    },
    learning_requirements: {
      type: 'object',
      properties: {
        recommended_level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced', 'unknown'] },
        recommended_depth: {
          type: ['string', 'null'],
          enum: ['overview', 'foundational', 'detailed', 'rigorous', null],
        },
        complexity: { type: ['string', 'null'], enum: ['low', 'medium', 'high', null] },
        abstractness: { type: ['string', 'null'], enum: ['concrete', 'moderate', 'abstract', null] },
        practical_requirement: {
          type: ['string', 'null'],
          enum: ['none', 'low', 'moderate', 'high', null],
        },
        mathematical_requirement: {
          type: ['string', 'null'],
          enum: ['none', 'basic', 'moderate', 'advanced', null],
        },
        required_knowledge: { type: 'array', items: { type: 'string' } },
        learning_objectives: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'recommended_level',
        'recommended_depth',
        'complexity',
        'abstractness',
        'practical_requirement',
        'mathematical_requirement',
        'required_knowledge',
        'learning_objectives',
      ],
    },
    clarification: {
      type: 'object',
      properties: {
        needed: { type: 'boolean' },
        reason: { type: ['string', 'null'] },
        question: { type: ['string', 'null'] },
        suggested_interpretations: { type: 'array', items: { type: 'string' } },
      },
      required: ['needed', 'reason', 'question', 'suggested_interpretations'],
    },
    confidence: {
      type: 'object',
      properties: {
        subject_identification: { type: 'number' },
        concept_understanding: { type: 'number' },
        ambiguity: { type: 'number' },
      },
      required: ['subject_identification', 'concept_understanding', 'ambiguity'],
    },
    warnings: { type: 'array', items: { type: 'string' } },
  },
  required: [
    'status',
    'identification',
    'concept_analysis',
    'relationships',
    'learning_requirements',
    'clarification',
    'confidence',
    'warnings',
  ],
};
