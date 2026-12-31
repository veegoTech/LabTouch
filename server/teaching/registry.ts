/**
 * LabTouch — Extensible Teaching Method Registry
 * Defines all 12 core teaching methods (A–L) and lets future phases register
 * additional methods without modifying the selector engine itself.
 */

import { type TeachingMethodDefinition, type TeachingMethodId } from './types.js';

const CORE_METHODS: TeachingMethodDefinition[] = [
  {
    id: 'text_explanation',
    label: 'Text Explanation',
    description: 'Clear definitions, core intuition, theories, rules, and concise conceptual summaries.',
    downstreamEngine: 'explanation_engine',
    existingIntegration: null,
  },
  {
    id: 'step_by_step_explanation',
    label: 'Step-by-Step Explanation',
    description: 'Ordered walkthroughs for sequential processes, derivations, procedures, and workflows.',
    downstreamEngine: 'explanation_engine',
    existingIntegration: null,
  },
  {
    id: 'diagram',
    label: 'Diagram & Visualisation',
    description: 'Labelled visual structures, flowcharts, concept maps, system architectures, and hierarchies.',
    downstreamEngine: 'diagram_engine',
    existingIntegration: null,
  },
  {
    id: 'interactive_simulation',
    label: 'Interactive Simulation',
    description: 'Hands-on model where students change variables or inputs and observe live cause-and-effect results.',
    downstreamEngine: 'simulation_engine',
    existingIntegration: 'POST /api/generate-simulator (sandboxed HTML/SVG/Canvas) & js/local-simulators.js',
  },
  {
    id: 'animation',
    label: 'Animation',
    description: 'Visual motion or transformation sequence showing change over time or internal mechanisms.',
    downstreamEngine: 'animation_engine',
    existingIntegration: null,
  },
  {
    id: 'interactive_activity',
    label: 'Interactive Learning Activity',
    description: 'Active practice such as sentence building, classification, sequencing, matching, or puzzles.',
    downstreamEngine: 'activity_engine',
    existingIntegration: null,
  },
  {
    id: 'real_world_examples',
    label: 'Real-World Examples',
    description: 'Concrete everyday analogies and practical applications connecting theory to real life.',
    downstreamEngine: 'explanation_engine',
    existingIntegration: null,
  },
  {
    id: 'timeline',
    label: 'Timeline',
    description: 'Chronological sequence highlighting eras, milestones, turning points, and historical order.',
    downstreamEngine: 'diagram_engine',
    existingIntegration: 'Compatible with existing timeline SVG view pattern in js/local-simulators.js',
  },
  {
    id: 'map_geographic',
    label: 'Map & Geographic Visualisation',
    description: 'Spatial map view showing locations, regions, boundaries, routes, climate zones, or coordinates.',
    downstreamEngine: 'diagram_engine',
    existingIntegration: 'Compatible with existing globe SVG view pattern in js/local-simulators.js',
  },
  {
    id: 'graphs_charts',
    label: 'Graphs & Charts',
    description: 'Numerical plots, curves, bars, or statistical charts illustrating quantitative relationships.',
    downstreamEngine: 'diagram_engine',
    existingIntegration: null,
  },
  {
    id: 'video_explanation',
    label: 'Video-Style Explanation',
    description: 'Narrated visual storyboard sequence summarizing the concept smoothly with captions and scenes.',
    downstreamEngine: 'video_engine',
    requiresExternalMedia: false, // Storyboard + captions + browser TTS works locally without a video API
    existingIntegration: null,
  },
  {
    id: 'comparison',
    label: 'Comparison',
    description: 'Side-by-side table or contrast view highlighting similarities, differences, pros, and cons.',
    downstreamEngine: 'diagram_engine',
    existingIntegration: null,
  },
];

const methodRegistry = new Map<TeachingMethodId, TeachingMethodDefinition>(
  CORE_METHODS.map((m) => [m.id, m]),
);

export function getRegisteredTeachingMethods(): TeachingMethodDefinition[] {
  return Array.from(methodRegistry.values());
}

export function getTeachingMethodById(id: TeachingMethodId): TeachingMethodDefinition | undefined {
  return methodRegistry.get(id);
}

/**
 * Extensibility hook: allows future phases or plugins to add new teaching
 * methods dynamically without rewriting the selector engine.
 */
export function registerTeachingMethod(definition: TeachingMethodDefinition): void {
  if (!definition || !definition.id || !definition.id.trim()) {
    throw new Error('Teaching method definition must include a non-empty id.');
  }
  const cleanId = definition.id.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
  methodRegistry.set(cleanId, { ...definition, id: cleanId });
}

export function unregisterCustomTeachingMethod(id: TeachingMethodId): void {
  if (CORE_METHODS.some((m) => m.id === id)) return;
  methodRegistry.delete(id);
}

/**
 * Score weighting (totals 1.0): prioritizes direct relevance and educational impact.
 */
export const SCORE_WEIGHTS = {
  relevance_score: 0.35,
  educational_value: 0.25,
  concept_suitability: 0.2,
  interaction_value: 0.1,
  complexity_suitability: 0.1,
} as const;

export function computeOverallScore(scores: {
  relevance_score: number;
  educational_value: number;
  concept_suitability: number;
  interaction_value: number;
  complexity_suitability: number;
}): number {
  const weighted =
    scores.relevance_score * SCORE_WEIGHTS.relevance_score +
    scores.educational_value * SCORE_WEIGHTS.educational_value +
    scores.concept_suitability * SCORE_WEIGHTS.concept_suitability +
    scores.interaction_value * SCORE_WEIGHTS.interaction_value +
    scores.complexity_suitability * SCORE_WEIGHTS.complexity_suitability;
  return Math.round(Math.max(0, Math.min(100, weighted)));
}
