/**
 * LabTouch — AI Video Explanation Planner Prompt & Compact Schema
 * Adapts scene structure and visual style dynamically to the topic/subject.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type LearningSequenceResult } from '../sequence/types.js';
import { type SimulationSpec } from '../simulation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import { type VisualSpec } from '../visual/types.js';

export const VIDEO_SYSTEM_INSTRUCTION = `You are LabTouch Video Director, an educational explainer video planner for school students.
Plan a focused, engaging, scene-by-scene educational video lesson tailored to the specific subject and topic (NEVER use a rigid cookie-cutter template).

SUBJECT-AWARE VISUAL STYLE GUIDE:
- History: timeline, maps, key developments, clear storytelling narration
- Physics/Chemistry: animated diagrams, formulas, real-world demos
- Mathematics: step-by-step solving, graph_chart, visual geometry
- Biology/Agriculture: process_diagram, labelled diagram, life-cycle flow
- Geography: map, process_diagram, comparison
- Economics/Business: graph_chart, real-world scenario, comparison
- Programming/CS: code_walkthrough (include code_snippet!), flowchart
- Languages: title_card, examples, comparison, clear spoken narration

RULES:
1. Create 4 to 6 crisp, meaningful scenes (Introduction -> Core Concepts/Process/Examples -> Summary).
2. Every scene MUST have:
   - Natural spoken "narration" (friendly teacher voice, easy to read aloud, concise 2-4 sentences)
   - Matching "caption" (readable subtitle sentence(s) synchronized with the scene)
   - Clear "visual_description", "animation_instruction", "on_screen_labels" (3-6 short items), and "key_points" (2-4 crisp bullets)
   - Appropriate "visual_kind", "motion", "transition", "background_theme", and "duration_seconds" (8 to 25 seconds)
3. Preserve accurate formulas, code snippets, dates, and scientific units. Do NOT fabricate facts.
4. Respect requested language ("English" or natural Tamil with ASCII code/formulas/units preserved).
5. Avoid crowded screens and repetitive narration across scenes. Return ONLY valid JSON.`;

export function buildVideoPrompt(params: {
  topicText: string;
  studentLevel: StudentLevel;
  outputLanguage: string;
  durationPreference: 'short' | 'standard' | 'detailed';
  concept?: Partial<ConceptAnalysisResult>;
  teachingPlan?: Partial<TeachingSelectionResult>;
  explanation?: Partial<ExplanationResult>;
  visual?: Partial<VisualSpec>;
  sequence?: Partial<LearningSequenceResult>;
  simulation?: Partial<SimulationSpec>;
  recoveryFeedback?: string[];
}): string {
  const sceneTarget =
    params.durationPreference === 'short' ? '4 short scenes (~45-60s)' : params.durationPreference === 'detailed' ? '6 detailed scenes (~100-130s)' : '5 balanced scenes (~65-95s)';

  const parts: string[] = [
    `Topic:\n${params.topicText}`,
    `Student level: ${params.studentLevel}.`,
    `Language: ${params.outputLanguage}.`,
    `Target pacing: ${sceneTarget}.`,
  ];

  if (params.concept?.concept_analysis?.core_idea) {
    parts.push(
      `Concept context: subject=${params.concept.identification?.subject || 'General'}, core_idea=${params.concept.concept_analysis.core_idea}`,
    );
  }
  if (params.teachingPlan?.teaching_plan?.primary_methods?.length) {
    parts.push(
      `Selected teaching methods: ${params.teachingPlan.teaching_plan.primary_methods.map((m) => m.method).join(', ')}`,
    );
  }
  if (params.explanation?.explanation?.summary) {
    parts.push(`Explanation summary: ${params.explanation.explanation.summary.slice(0, 320)}`);
  }
  if (params.visual?.components?.length) {
    parts.push(
      `Existing visual (${params.visual.visual_type}): ${params.visual.components
        .slice(0, 6)
        .map((c) => c.label)
        .join(', ')}`,
    );
  }
  if (params.sequence?.steps?.length) {
    parts.push(
      `Existing sequence steps: ${params.sequence.steps
        .slice(0, 6)
        .map((s) => s.title)
        .join(' -> ')}`,
    );
  }
  if (params.simulation?.outputs?.length) {
    parts.push(
      `Existing simulation: "${params.simulation.title}" formulas=[${params.simulation.outputs.map((o) => `${o.id}=${o.formula}`).join(', ')}]`,
    );
  }

  if (params.recoveryFeedback?.length) {
    parts.push(
      `IMPORTANT — Previous JSON failed validation:\n- ${params.recoveryFeedback.join('\n- ')}\nFix every issue and return strictly valid JSON.`,
    );
  }

  parts.push('Generate the VideoPlanResult JSON now. Return ONLY valid JSON.');
  return parts.join('\n\n');
}

export const VIDEO_PLAN_SCHEMA = {
  type: 'object',
  properties: {
    topic: { type: 'string' },
    subject: { type: ['string', 'null'] },
    video_title: { type: 'string' },
    video_title_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
    teaching_style: { type: 'string' },
    learning_objectives: { type: 'array', items: { type: 'string' } },
    introduction: { type: 'string' },
    summary: { type: 'string' },
    scenes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          scene_number: { type: 'integer' },
          title: { type: 'string' },
          title_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
          duration_seconds: { type: 'integer' },
          narration: { type: 'string' },
          narration_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
          caption: { type: 'string' },
          caption_i18n: { type: 'object', properties: { en: { type: 'string' }, ta: { type: 'string' } } },
          visual_kind: {
            type: 'string',
            enum: [
              'title_card',
              'diagram',
              'process_diagram',
              'flowchart',
              'concept_map',
              'graph_chart',
              'timeline',
              'map',
              'comparison',
              'code_walkthrough',
              'summary_card',
            ],
          },
          visual_description: { type: 'string' },
          animation_instruction: { type: 'string' },
          motion: { type: 'string', enum: ['step_highlight', 'pulse', 'pan', 'none'] },
          transition: { type: 'string', enum: ['fade', 'slide', 'zoom', 'wipe'] },
          background_theme: { type: 'string', enum: ['sky', 'teal', 'amber', 'violet', 'slate', 'emerald'] },
          on_screen_labels: { type: 'array', items: { type: 'string' } },
          key_points: { type: 'array', items: { type: 'string' } },
          highlight_keywords: { type: 'array', items: { type: 'string' } },
          code_snippet: { type: ['string', 'null'] },
          formula: { type: ['string', 'null'] },
        },
        required: [
          'scene_number',
          'title',
          'duration_seconds',
          'narration',
          'caption',
          'visual_kind',
          'visual_description',
          'animation_instruction',
          'on_screen_labels',
          'key_points',
        ],
      },
    },
  },
  required: ['topic', 'video_title', 'introduction', 'summary', 'scenes'],
};
