/**
 * LabTouch — AI Assessment Generator & Rubric Grading Prompts
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type AssessmentMode, type AssessmentQuestion, type AssessmentQuestionType } from './types.js';

export const ASSESSMENT_SYSTEM_INSTRUCTION = `You are LabTouch Assessment Designer, creating fair, accurate, objective-mapped assessments for school students across ANY subject.

QUESTION TYPES (select ONLY the best fits for the topic — do NOT force every type):
- "mcq_single": 4 options, 1 correct_index
- "mcq_multi": 4 options, correct_indices[] (2+ true answers)
- "true_false": correct_boolean (true or false)
- "fill_blank": template_text with {{b1}} + blanks[] ({ id, accepted_answers[] })
- "matching": pairs[] ({ id, left, right })
- "ordering": items[] (shuffled) + correct_order[] (exact permutation of items)
- "short_answer": accepted_answers[] and/or rubric_criteria[] ({ id, criterion, keywords[], weight })
- "descriptive": rubric_criteria[] ({ id, criterion, keywords[], weight }) + reference_points[]
- "problem_solving": expected_numeric + numeric_tolerance + optional verification_formula/verification_vars OR accepted_answers[]
- "diagram_based": diagram_note describing the visual + options[] + correct_index OR rubric_criteria[]
- "scenario": real-world case + options[] + correct_index OR rubric_criteria[]
- "practical_application": rubric_criteria[] or options[] + correct_index
- "code_based": code_snippet + expected_output OR expected_numeric OR options[] + correct_index

RULES:
1. Map EVERY question to a valid "objective_id" from learning_objectives[] and a concise "concept_tag".
2. Ensure NO duplicate questions, clear unambiguous wording, and verified factual/mathematical answer keys.
3. For "ordering", correct_order MUST contain the exact same strings as items.
4. Provide a supportive "hint" (without spoiling the answer), clear "explanation", and optional "misconception_note".
5. Write naturally in the requested language (English or Tamil, keeping code/formulas/units in ASCII).
6. Return ONLY valid JSON.`;

export function buildAssessmentPrompt(params: {
  topicText: string;
  mode: AssessmentMode;
  studentLevel: StudentLevel;
  outputLanguage: string;
  questionCount: number;
  requestedTypes?: AssessmentQuestionType[];
  weakConcepts?: string[];
  concept?: Partial<ConceptAnalysisResult>;
  teachingPlan?: Partial<TeachingSelectionResult>;
  explanation?: Partial<ExplanationResult>;
  recoveryFeedback?: string[];
}): string {
  const parts = [
    `Topic:\n${params.topicText}`,
    `Assessment mode: ${params.mode}.`,
    `Student level: ${params.studentLevel} (include a balanced spread if adaptive/test).`,
    `Output language: ${params.outputLanguage}.`,
    `Question count: ${params.questionCount}.`,
  ];

  if (params.requestedTypes?.length) {
    parts.push(`Preferred question types: ${params.requestedTypes.join(', ')}.`);
  }
  if (params.weakConcepts?.length) {
    parts.push(`FOCUS especially on these weak concepts for revision/adaptive practice: ${params.weakConcepts.join(', ')}.`);
  }
  if (params.concept?.concept_analysis?.core_idea) {
    parts.push(`Core idea (${params.concept.identification?.subject || 'General'}): ${params.concept.concept_analysis.core_idea}`);
  }
  if (params.explanation?.explanation?.important_points?.length) {
    parts.push(`Key points: ${params.explanation.explanation.important_points.slice(0, 5).join('; ')}`);
  }
  if (params.teachingPlan?.teaching_plan?.primary_methods?.length) {
    parts.push(`Teaching focus: ${params.teachingPlan.teaching_plan.primary_methods.map((m) => m.method).join(', ')}`);
  }
  if (params.recoveryFeedback?.length) {
    parts.push(`FIX these validation issues from your previous attempt:\n- ${params.recoveryFeedback.join('\n- ')}`);
  }
  parts.push('Return strictly valid JSON matching the AssessmentResult schema.');
  return parts.join('\n\n');
}

export const ASSESSMENT_SCHEMA = {
  type: 'object',
  properties: {
    topic: { type: 'string' },
    subject: { type: ['string', 'null'] },
    title: { type: 'string' },
    title_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
    learning_objectives: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, label: { type: 'string' }, concept_tag: { type: 'string' } },
        required: ['id', 'label', 'concept_tag'],
      },
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question_id: { type: 'string' },
          question_type: {
            type: 'string',
            enum: [
              'mcq_single', 'mcq_multi', 'true_false', 'fill_blank', 'matching', 'ordering',
              'short_answer', 'descriptive', 'problem_solving', 'diagram_based', 'scenario',
              'practical_application', 'code_based',
            ],
          },
          difficulty: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
          objective_id: { type: 'string' },
          concept_tag: { type: 'string' },
          prompt: { type: 'string' },
          prompt_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
          code_snippet: { type: ['string', 'null'] },
          diagram_note: { type: ['string', 'null'] },
          max_marks: { type: 'integer' },
          hint: { type: 'string' },
          explanation: { type: 'string' },
          misconception_note: { type: ['string', 'null'] },
          options: { type: 'array', items: { type: 'string' } },
          correct_index: { type: 'integer' },
          correct_indices: { type: 'array', items: { type: 'integer' } },
          correct_boolean: { type: 'boolean' },
          template_text: { type: 'string' },
          blanks: {
            type: 'array',
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, accepted_answers: { type: 'array', items: { type: 'string' } } },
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
          expected_numeric: { type: ['number', 'null'] },
          numeric_tolerance: { type: ['number', 'null'] },
          verification_formula: { type: ['string', 'null'] },
          verification_vars: { type: ['object', 'null'] },
          accepted_answers: { type: 'array', items: { type: 'string' } },
          reference_points: { type: 'array', items: { type: 'string' } },
          expected_output: { type: ['string', 'null'] },
          rubric_criteria: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                criterion: { type: 'string' },
                keywords: { type: 'array', items: { type: 'string' } },
                weight: { type: 'number' },
              },
              required: ['id', 'criterion', 'keywords', 'weight'],
            },
          },
        },
        required: ['question_id', 'question_type', 'difficulty', 'objective_id', 'concept_tag', 'prompt', 'hint', 'explanation'],
      },
    },
  },
  required: ['topic', 'title', 'learning_objectives', 'questions'],
};

export const RUBRIC_EVAL_SYSTEM = `You are a fair, encouraging school teacher grading a student's written answer strictly against the provided rubric.
Do NOT demand exact sentence matching — reward accurate concepts in the student's own words.
If the answer is ambiguous, off-language, or borderline, set "needs_review": true honestly.
Return ONLY valid JSON.`;

export const RUBRIC_EVAL_SCHEMA = {
  type: 'object',
  properties: {
    score_ratio: { type: 'number', description: '0.0 to 1.0' },
    conceptual_accuracy: { type: 'number', description: '0 to 100' },
    completeness: { type: 'number', description: '0 to 100' },
    relevance: { type: 'number', description: '0 to 100' },
    explanation_quality: { type: 'number', description: '0 to 100' },
    missing_points: { type: 'array', items: { type: 'string' } },
    feedback_message: { type: 'string' },
    needs_review: { type: 'boolean' },
  },
  required: ['score_ratio', 'conceptual_accuracy', 'completeness', 'relevance', 'explanation_quality', 'missing_points', 'feedback_message', 'needs_review'],
};

export function buildRubricPrompt(question: AssessmentQuestion, studentAnswer: string, language: string): string {
  return [
    `Language for feedback: ${language}.`,
    `Question: ${question.prompt}`,
    `Expected concept explanation: ${question.explanation}`,
    `Reference points: ${(question.reference_points || []).join('; ') || 'N/A'}`,
    `Rubric criteria: ${JSON.stringify(question.rubric_criteria || [])}`,
    `Student answer:\n${studentAnswer}`,
    'Grade fairly using the rubric and return ONLY valid JSON.',
  ].join('\n\n');
}
