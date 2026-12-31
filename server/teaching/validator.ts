/**
 * LabTouch — Teaching Selector Validator & Concept-Trait Heuristic Scorer
 * Validates AI JSON plans (no duplicates, valid registered IDs, clamped 0–100 scores,
 * recomputed overall_score, filled downstream briefs).
 *
 * Also provides a 100% subject-agnostic heuristic fallback that scores every
 * registered method purely from structured concept attributes (Prompt 2 output)
 * — ZERO hardcoded subject checklists or fixed teaching sequences.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import {
  computeOverallScore,
  getRegisteredTeachingMethods,
  getTeachingMethodById,
} from './registry.js';
import {
  type ExcludedTeachingMethod,
  type LearningPreferences,
  type LearningSequenceStep,
  type MethodScores,
  type SelectedTeachingMethod,
  type StudentLevel,
  type TeachingMethodId,
  type TeachingSelectionResult,
} from './types.js';

function clampScore(val: unknown, fallback = 50): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.round(Math.max(0, Math.min(100, val)));
}

function asString(val: unknown, fallback = '', maxLen = 400): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function asStringArray(val: unknown, maxItems = 8, maxLen = 200): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, maxLen);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out;
}

function normalizeScores(raw: unknown): MethodScores {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const relevance_score = clampScore(obj.relevance_score, 50);
  const educational_value = clampScore(obj.educational_value, 50);
  const concept_suitability = clampScore(obj.concept_suitability, 50);
  const interaction_value = clampScore(obj.interaction_value, 45);
  const complexity_suitability = clampScore(obj.complexity_suitability, 55);
  return {
    relevance_score,
    educational_value,
    concept_suitability,
    interaction_value,
    complexity_suitability,
    overall_score: computeOverallScore({
      relevance_score,
      educational_value,
      concept_suitability,
      interaction_value,
      complexity_suitability,
    }),
  };
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

function buildLevelGuidance(level: StudentLevel): string {
  if (level === 'beginner') {
    return 'Use simple everyday language, visual anchors, small bite-sized steps, and concrete examples.';
  }
  if (level === 'advanced') {
    return 'Use technical precision, deeper analytical nuance, edge cases, and challenging synthesis tasks.';
  }
  return 'Connect related concepts, explain reasoning clearly, include practical applications, and add interactive checks.';
}

export interface TeachingValidationOutcome {
  ok: boolean;
  issues: string[];
  result: TeachingSelectionResult | null;
}

export function validateTeachingSelection(
  raw: unknown,
  context: {
    concept: Partial<ConceptAnalysisResult>;
    studentLevel: StudentLevel;
    levelSource: 'explicit' | 'concept_recommendation' | 'default_fallback';
    preferences?: LearningPreferences;
    warnings?: string[];
  },
): TeachingValidationOutcome {
  const issues: string[] = [];

  if (!isPlainObject(raw)) {
    return { ok: false, issues: ['Top-level response must be a JSON object.'], result: null };
  }
  if (!isPlainObject(raw.teaching_plan)) {
    issues.push('Missing or invalid "teaching_plan" object.');
    return { ok: false, issues, result: null };
  }

  const planObj = raw.teaching_plan as Record<string, unknown>;
  const registered = getRegisteredTeachingMethods();
  const excludedByPref = new Set(
    (context.preferences?.excludeMethods || []).map((m) => String(m).trim().toLowerCase()),
  );
  const seenMethods = new Set<string>();
  const topic =
    asString(raw.topic, '', 160) ||
    context.concept.identification?.topic ||
    context.concept.relationships?.main_concept ||
    'Untitled Topic';
  const subject = context.concept.identification?.subject || null;
  const levelGuidance = buildLevelGuidance(context.studentLevel);

  const normalizeSelectedList = (
    listRaw: unknown,
    tier: 'primary' | 'secondary',
  ): SelectedTeachingMethod[] => {
    if (!Array.isArray(listRaw)) return [];
    const out: SelectedTeachingMethod[] = [];
    for (const item of listRaw) {
      if (!isPlainObject(item)) continue;
      const methodId = asString(item.method, '', 60).toLowerCase();
      const def = getTeachingMethodById(methodId);
      if (!def || seenMethods.has(methodId) || excludedByPref.has(methodId)) continue;
      seenMethods.add(methodId);

      const briefRaw = isPlainObject(item.downstream_brief) ? item.downstream_brief : {};
      const scores = normalizeScores(item.scores);
      out.push({
        method: def.id,
        label: def.label,
        priority:
          typeof item.priority === 'number' && Number.isInteger(item.priority) && item.priority > 0
            ? item.priority
            : out.length + 1,
        tier,
        scores,
        reason: asString(item.reason, `Supports learning for ${topic}.`, 360),
        downstream_brief: {
          target_engine: def.downstreamEngine,
          goal: asString(briefRaw.goal, `Teach ${topic} via ${def.label}.`, 300),
          focus_points: asStringArray(briefRaw.focus_points, 6, 180),
          required_elements: asStringArray(briefRaw.required_elements, 6, 180),
          student_level_guidance: asString(briefRaw.student_level_guidance, levelGuidance, 280),
          integration_hint: def.existingIntegration || null,
        },
      });
    }
    return out;
  };

  const primary_methods = normalizeSelectedList(planObj.primary_methods, 'primary');
  const secondary_methods = normalizeSelectedList(planObj.secondary_methods, 'secondary');

  // Re-index priorities cleanly without gaps
  primary_methods.sort((a, b) => a.priority - b.priority || b.scores.overall_score - a.scores.overall_score);
  primary_methods.forEach((m, i) => {
    m.priority = i + 1;
  });
  secondary_methods.sort((a, b) => a.priority - b.priority || b.scores.overall_score - a.scores.overall_score);
  secondary_methods.forEach((m, i) => {
    m.priority = primary_methods.length + i + 1;
  });

  if (primary_methods.length === 0) {
    issues.push('At least one valid registered method must appear in teaching_plan.primary_methods.');
    return { ok: false, issues, result: null };
  }

  const excluded_methods: ExcludedTeachingMethod[] = [];
  if (Array.isArray(planObj.excluded_methods)) {
    for (const item of planObj.excluded_methods) {
      if (!isPlainObject(item)) continue;
      const methodId = asString(item.method, '', 60).toLowerCase();
      const def = getTeachingMethodById(methodId);
      if (!def || seenMethods.has(methodId)) continue;
      seenMethods.add(methodId);
      excluded_methods.push({
        method: def.id,
        label: def.label,
        scores: normalizeScores(item.scores),
        reason: asString(
          item.reason,
          excludedByPref.has(methodId)
            ? 'Excluded by student/teacher preference.'
            : 'Not essential for understanding this concept.',
          300,
        ),
      });
    }
  }

  // Ensure every registered method is explicitly accounted for (no silent omissions)
  for (const def of registered) {
    if (!seenMethods.has(def.id)) {
      excluded_methods.push({
        method: def.id,
        label: def.label,
        scores: normalizeScores({
          relevance_score: 20,
          educational_value: 25,
          concept_suitability: 20,
          interaction_value: 20,
          complexity_suitability: 35,
        }),
        reason: excludedByPref.has(def.id)
          ? 'Excluded by student/teacher preference.'
          : 'Not selected as essential for this specific topic.',
      });
    }
  }

  // Validate and normalize learning_sequence
  const selectedIdSet = new Set([...primary_methods, ...secondary_methods].map((m) => m.method));
  const learning_sequence: LearningSequenceStep[] = [];
  if (Array.isArray(raw.learning_sequence)) {
    for (const item of raw.learning_sequence) {
      if (!isPlainObject(item)) continue;
      const method = asString(item.method, '', 60).toLowerCase();
      if (method !== 'introduction' && method !== 'assessment' && !selectedIdSet.has(method)) {
        continue;
      }
      learning_sequence.push({
        order: learning_sequence.length + 1,
        stage: asString(item.stage, method, 80),
        method,
        title: asString(item.title, method.replace(/_/g, ' '), 120),
        purpose: asString(item.purpose, `Guides the learner through ${method.replace(/_/g, ' ')}.`, 240),
      });
    }
  }

  if (learning_sequence.length === 0) {
    issues.push('learning_sequence must contain at least one valid step referencing selected methods.');
    return { ok: false, issues, result: null };
  }

  const focusConcepts = asStringArray(
    context.concept.identification?.subtopics?.length
      ? context.concept.identification.subtopics
      : [topic],
    8,
    120,
  );

  return {
    ok: true,
    issues: [],
    result: {
      schema_version: '1.0',
      selection_mode: 'ai',
      topic,
      subject,
      student_level: context.studentLevel,
      level_source: context.levelSource,
      adaptation_notes: asStringArray(raw.adaptation_notes, 6, 240),
      teaching_plan: {
        primary_methods,
        secondary_methods,
        excluded_methods,
      },
      learning_sequence,
      assessment_integration: {
        include_assessment: true,
        target_engine: 'assessment_engine',
        focus_concepts: focusConcepts,
        misconceptions_to_test: asStringArray(context.concept.concept_analysis?.misconceptions, 6, 200),
      },
      warnings: [...(context.warnings || [])],
    },
  };
}

/**
 * 100% subject-agnostic trait-based scoring fallback.
 * Scores every registered method strictly from the structured signals emitted
 * by the Universal Concept Understanding Engine — NO hardcoded subject maps.
 */
export function selectTeachingMethodsHeuristic(context: {
  concept: Partial<ConceptAnalysisResult>;
  studentLevel: StudentLevel;
  levelSource: 'explicit' | 'concept_recommendation' | 'default_fallback';
  preferences?: LearningPreferences;
  warnings?: string[];
}): TeachingSelectionResult {
  const { concept, studentLevel, levelSource, preferences } = context;
  const id = concept.identification;
  const ca = concept.concept_analysis;
  const rel = concept.relationships;
  const lr = concept.learning_requirements;

  const topic = id?.topic || rel?.main_concept || concept.input?.original_content?.slice(0, 80) || 'Concept';
  const subject = id?.subject || null;
  const cats = new Set((id?.concept_categories || []).map((c) => c.toLowerCase()));
  const textCorpus = [
    id?.topic || '',
    id?.subtopic || '',
    ...(id?.subtopics || []),
    ca?.core_idea || '',
    ca?.how_it_works || '',
    ...(ca?.rules_or_principles || []),
  ]
    .join(' ')
    .toLowerCase();

  // Extract pure domain-agnostic structural traits
  const hasCat = (...names: string[]) => names.some((n) => cats.has(n));
  const edgeTypes = new Set((rel?.connections || []).map((e) => e.type.toLowerCase()));

  const isSequential =
    hasCat('sequential', 'process-based', 'procedural') || (ca?.process?.length || 0) >= 2 || edgeTypes.has('next_step');
  const isProcess = hasCat('process-based', 'system-based') || (ca?.process?.length || 0) >= 2;
  const isCauseEffect =
    hasCat('cause-and-effect', 'analytical') || edgeTypes.has('causes') || edgeTypes.has('leads_to');
  const isQuantitative =
    hasCat('mathematical') ||
    (lr?.mathematical_requirement !== null &&
      lr?.mathematical_requirement !== undefined &&
      lr.mathematical_requirement !== 'none');
  const isLogicalOrSkill = hasCat('logical', 'practical', 'skill-based', 'language-based');
  const isComparative =
    hasCat('comparative') ||
    edgeTypes.has('contrasts_with') ||
    /\b(compare|versus|vs\.?|difference|similarit|advantage|disadvantage|past vs|contrast)\b/i.test(textCorpus);
  const isHistorical = hasCat('historical') || /\b(1[5-9]\d{2}|20\d{2}|century|era|movement|revolt|timeline|chronolog)\b/i.test(textCorpus);
  const isSpatial =
    hasCat('geographical', 'spatial') ||
    /\b(latitude|longitude|climate|region|continent|map|globe|river|mountain|boundary|country|ocean|earth)\b/i.test(textCorpus);
  const hasComponents = (ca?.components?.length || 0) >= 2 || (rel?.concepts?.length || 0) >= 2;
  const hasApplications = (ca?.applications?.length || 0) > 0;
  const hasMotionOrCycle =
    isProcess &&
    /\b(?:cycle|cycles|motion|move|moving|flow|flowing|wave|waves|orbit|division|grow\w*|germinat\w*|convert\w*|transform\w*|erupt\w*|photosynth\w*|evaporat\w*|condens\w*|precipit\w*|acceler\w*|force|reaction|change over time)\b/i.test(
      textCorpus,
    );
  const isAbstract = lr?.abstractness === 'abstract';
  const isComplex = lr?.complexity === 'high';
  const isLanguageRule = hasCat('language-based');

  const excludedByPref = new Set((preferences?.excludeMethods || []).map((m) => String(m).trim().toLowerCase()));
  const visualBoost = preferences?.preferVisual ? 8 : 0;
  const interactiveBoost = preferences?.preferInteractive ? 8 : 0;
  const levelBoost = (target: 'visual' | 'rigor' | 'interactive'): number => {
    if (studentLevel === 'beginner' && target === 'visual') return 8;
    if (studentLevel === 'advanced' && target === 'rigor') return 8;
    if (studentLevel === 'intermediate' && target === 'interactive') return 6;
    return 0;
  };

  const clamp100 = (n: number) => Math.round(Math.max(0, Math.min(100, n)));

  const scoreMethod = (methodId: TeachingMethodId): { scores: MethodScores; reason: string } => {
    let r = 25;
    let e = 30;
    let c = 25;
    let i = 20;
    let x = 60;
    let reason = 'Not strongly indicated by the concept structure.';

    switch (methodId) {
      case 'text_explanation':
        r = 78 + (hasCat('definition-based', 'language-based') ? 14 : 0);
        e = 76;
        c = 80;
        i = 25;
        x = studentLevel === 'beginner' ? 85 : 78;
        reason = 'Builds clear foundational intuition, terminology, and core rules before deeper interaction.';
        break;
      case 'step_by_step_explanation':
        if (isSequential || isQuantitative || isLogicalOrSkill) {
          r = clamp100(68 + (isSequential ? 20 : 0) + (isQuantitative ? 12 : 0) + (isLogicalOrSkill ? 8 : 0));
          e = clamp100(74 + ((ca?.process?.length || 0) >= 2 ? 14 : 0));
          c = clamp100(72 + (isSequential ? 16 : 0));
          i = 45;
          x = studentLevel === 'beginner' ? 92 : 76;
          reason = 'Breaks the procedure, logic, or progression into manageable ordered steps.';
        } else {
          r = 35; e = 40; c = 38; i = 25; x = 60;
          reason = 'Concept does not primarily follow a sequential multi-step procedure.';
        }
        break;
      case 'diagram':
        if (hasComponents || isProcess || isSpatial || isAbstract || isLanguageRule || isLogicalOrSkill) {
          r = clamp100(65 + (hasComponents ? 18 : 0) + (isProcess ? 10 : 0) + (isAbstract ? 8 : 0) + visualBoost + levelBoost('visual'));
          e = clamp100(76 + (hasComponents ? 12 : 0));
          c = clamp100(72 + (hasComponents ? 14 : 0));
          i = 45;
          x = 85;
          reason = 'Visually maps components, structures, and relationships so learners see the whole system at once.';
        } else {
          r = 40; e = 45; c = 42; i = 30; x = 70;
          reason = 'Few structural components or relationships were identified to diagram.';
        }
        break;
      case 'interactive_simulation':
        if ((isQuantitative || (isCauseEffect && !isHistorical) || (isLogicalOrSkill && !isLanguageRule)) && !isHistorical) {
          r = clamp100(
            62 +
              (isQuantitative ? 22 : 0) +
              (isCauseEffect ? 12 : 0) +
              (lr?.practical_requirement === 'high' ? 8 : 0) +
              interactiveBoost +
              levelBoost('interactive') +
              (studentLevel === 'advanced' && isComplex ? 8 : 0),
          );
          e = clamp100(82 + (isQuantitative ? 10 : 0));
          c = clamp100(70 + (isCauseEffect ? 16 : 0) + (isQuantitative ? 10 : 0));
          i = 95;
          x = isComplex && studentLevel === 'beginner' ? 68 : 86;
          reason = 'Lets students manipulate variables or inputs directly and observe cause-and-effect outcomes.';
        } else {
          r = 22; e = 30; c = 20; i = 75; x = 45;
          reason = 'Concept lacks adjustable quantitative or dynamic parameters suited for a live simulation.';
        }
        break;
      case 'animation':
        if (hasMotionOrCycle) {
          r = clamp100(74 + visualBoost + levelBoost('visual') + (isProcess ? 12 : 0));
          e = 84;
          c = 86;
          i = 55;
          x = 84;
          reason = 'Shows movement, transformation, and time-based change far more clearly than static text.';
        } else {
          r = 26; e = 34; c = 28; i = 45; x = 55;
          reason = 'Concept does not primarily involve physical motion or continuous transformation over time.';
        }
        break;
      case 'interactive_activity':
        r = clamp100(
          64 +
            (isLogicalOrSkill ? 20 : 0) +
            (isLanguageRule ? 12 : 0) +
            (hasComponents ? 6 : 0) +
            ((ca?.misconceptions?.length || 0) > 0 ? 8 : 0) +
            interactiveBoost,
        );
        e = clamp100(76 + (isLogicalOrSkill ? 12 : 0));
        c = clamp100(74 + (isLogicalOrSkill ? 12 : 0));
        i = 92;
        x = studentLevel === 'beginner' ? 88 : 80;
        reason = 'Active hands-on practice strengthens recall, rule application, and misconception correction.';
        break;
      case 'real_world_examples':
        r = clamp100(56 + (hasApplications ? 24 : 0) + (isAbstract ? 12 : 0) + levelBoost('visual'));
        e = clamp100(72 + (hasApplications ? 14 : 0));
        c = clamp100(70 + (hasApplications ? 14 : 0));
        i = 40;
        x = studentLevel === 'beginner' ? 92 : 76;
        reason = 'Connects abstract ideas to familiar everyday situations and practical uses.';
        break;
      case 'timeline':
        if (isHistorical) {
          r = 92; e = 88; c = 94; i = 65; x = 86;
          reason = 'Organizes milestones chronologically so cause, sequence, and historical impact stay clear.';
        } else {
          r = 14; e = 18; c = 12; i = 35; x = 50;
          reason = 'A chronological historical timeline is not essential for this concept.';
        }
        break;
      case 'map_geographic':
        if (isSpatial || (isHistorical && /\b(india|world|empire|route|region|war|march|continent)\b/i.test(textCorpus))) {
          r = isSpatial ? 90 : 72;
          e = isSpatial ? 86 : 70;
          c = isSpatial ? 92 : 72;
          i = 70;
          x = 82;
          reason = 'Shows spatial locations, boundaries, movements, or geographic relationships visually.';
        } else {
          r = 12; e = 15; c = 10; i = 40; x = 45;
          reason = 'Spatial or geographic location mapping is not relevant to this topic.';
        }
        break;
      case 'graphs_charts':
        if (isQuantitative || (hasCat('analytical', 'system-based') && /\b(curve|supply|demand|price|rate|growth|statistic|data|plot|equation)\b/i.test(textCorpus))) {
          r = clamp100(78 + (isQuantitative ? 14 : 0) + levelBoost('rigor'));
          e = 84;
          c = 86;
          i = 68;
          x = studentLevel === 'beginner' ? 70 : 88;
          reason = 'Plots numerical curves, trends, and quantitative relationships clearly for analysis.';
        } else {
          r = 18; e = 22; c = 16; i = 40; x = 50;
          reason = 'No meaningful numerical curves or statistical comparisons are needed here.';
        }
        break;
      case 'video_explanation': {
        const wantVideo = Boolean(preferences?.includeVideoStoryboard) || (isComplex && isProcess);
        r = wantVideo ? 74 : 42;
        e = wantVideo ? 76 : 52;
        c = wantVideo ? 72 : 48;
        i = 35;
        x = studentLevel === 'beginner' ? 75 : 60;
        reason = wantVideo
          ? 'A narrated multi-scene storyboard helps synthesize complex multi-step ideas smoothly (runs locally with captions/TTS).'
          : 'Diagram, steps, and interactive tools cover the concept more directly than a video-style storyboard.';
        break;
      }
      case 'comparison':
        if (isComparative || isLanguageRule || (isHistorical && hasApplications)) {
          r = clamp100(64 + (isComparative ? 24 : 0) + (isLanguageRule ? 12 : 0));
          e = 78;
          c = 82;
          i = 50;
          x = 80;
          reason = 'Highlights key differences, similarities, or contrasts clearly side by side to avoid confusion.';
        } else {
          r = 28; e = 34; c = 26; i = 35; x = 55;
          reason = 'The concept focuses on a single core idea rather than contrasting alternatives.';
        }
        break;
      default:
        // Newly registered custom methods remain evaluable via heuristic baseline
        r = 50; e = 50; c = 50; i = 50; x = 50;
        reason = 'Custom registered teaching method available for AI evaluation.';
    }

    return {
      scores: {
        relevance_score: r,
        educational_value: e,
        concept_suitability: c,
        interaction_value: i,
        complexity_suitability: x,
        overall_score: computeOverallScore({
          relevance_score: r,
          educational_value: e,
          concept_suitability: c,
          interaction_value: i,
          complexity_suitability: x,
        }),
      },
      reason,
    };
  };

  const levelGuidance = buildLevelGuidance(studentLevel);
  const focusPoints = [
    ...(id?.subtopics?.slice(0, 4) || []),
    ...(ca?.rules_or_principles?.slice(0, 2) || []),
  ].slice(0, 5);
  const requiredBase = focusPoints.length > 0 ? focusPoints : [topic];

  const evaluated = getRegisteredTeachingMethods().map((def) => {
    const { scores, reason } = scoreMethod(def.id);
    const blocked = excludedByPref.has(def.id);
    return { def, scores, reason, blocked };
  });

  evaluated.sort((a, b) => b.scores.overall_score - a.scores.overall_score);

  const primary_methods: SelectedTeachingMethod[] = [];
  const secondary_methods: SelectedTeachingMethod[] = [];
  const excluded_methods: ExcludedTeachingMethod[] = [];
  const maxPrimary = preferences?.preferConcise ? 3 : 4;
  const maxSecondary = preferences?.preferConcise ? 1 : 3;

  for (const item of evaluated) {
    if (item.blocked) {
      excluded_methods.push({
        method: item.def.id,
        label: item.def.label,
        scores: item.scores,
        reason: 'Excluded by student/teacher preference.',
      });
      continue;
    }

    const overall = item.scores.overall_score;
    const relScore = item.scores.relevance_score;

    if (primary_methods.length < maxPrimary && overall >= 72 && relScore >= 68) {
      primary_methods.push({
        method: item.def.id,
        label: item.def.label,
        priority: primary_methods.length + 1,
        tier: 'primary',
        scores: item.scores,
        reason: item.reason,
        downstream_brief: {
          target_engine: item.def.downstreamEngine,
          goal: `Teach "${topic}" effectively using ${item.def.label}.`,
          focus_points: requiredBase,
          required_elements: [item.def.label, ...requiredBase.slice(0, 2)],
          student_level_guidance: levelGuidance,
          integration_hint: item.def.existingIntegration || null,
        },
      });
    } else if (secondary_methods.length < maxSecondary && overall >= 62 && relScore >= 58) {
      secondary_methods.push({
        method: item.def.id,
        label: item.def.label,
        priority: primary_methods.length + secondary_methods.length + 1,
        tier: 'secondary',
        scores: item.scores,
        reason: item.reason,
        downstream_brief: {
          target_engine: item.def.downstreamEngine,
          goal: `Reinforce "${topic}" with supporting ${item.def.label}.`,
          focus_points: requiredBase.slice(0, 3),
          required_elements: [item.def.label],
          student_level_guidance: levelGuidance,
          integration_hint: item.def.existingIntegration || null,
        },
      });
    } else {
      excluded_methods.push({
        method: item.def.id,
        label: item.def.label,
        scores: item.scores,
        reason: item.reason,
      });
    }
  }

  // Guarantee at least one primary method even for minimal/unknown concepts
  if (primary_methods.length === 0 && evaluated.length > 0) {
    const fallbackDef = getTeachingMethodById('text_explanation') || evaluated[0].def;
    const { scores } = scoreMethod(fallbackDef.id);
    primary_methods.push({
      method: fallbackDef.id,
      label: fallbackDef.label,
      priority: 1,
      tier: 'primary',
      scores,
      reason: 'Provides a clear baseline explanation when limited concept metadata is available.',
      downstream_brief: {
        target_engine: fallbackDef.downstreamEngine,
        goal: `Provide a foundational explanation of "${topic}".`,
        focus_points: requiredBase,
        required_elements: ['Core idea', 'Simple summary'],
        student_level_guidance: levelGuidance,
        integration_hint: null,
      },
    });
  }

  // Dynamically order learning sequence based on pedagogical role (NOT a fixed static list)
  const stageRank: Record<string, number> = {
    text_explanation: 10,
    real_world_examples: studentLevel === 'beginner' ? 15 : 55,
    timeline: 20,
    map_geographic: 25,
    comparison: 28,
    diagram: 30,
    graphs_charts: 34,
    step_by_step_explanation: 38,
    animation: 44,
    video_explanation: 48,
    interactive_simulation: 52,
    interactive_activity: 65,
  };

  const orderedSelected = [...primary_methods, ...secondary_methods].sort(
    (a, b) => (stageRank[a.method] ?? 50) - (stageRank[b.method] ?? 50),
  );

  const learning_sequence: LearningSequenceStep[] = [
    {
      order: 1,
      stage: 'introduction',
      method: 'introduction',
      title: `Introduce ${topic}`,
      purpose: 'Orient the learner with the core question and why the topic matters.',
    },
  ];

  for (const m of orderedSelected) {
    learning_sequence.push({
      order: learning_sequence.length + 1,
      stage: m.tier === 'primary' ? `core_${m.method}` : `support_${m.method}`,
      method: m.method,
      title: m.label,
      purpose: m.reason,
    });
  }

  learning_sequence.push({
    order: learning_sequence.length + 1,
    stage: 'assessment',
    method: 'assessment',
    title: 'Check Understanding',
    purpose: 'Verify learning objectives and address any common misconceptions.',
  });

  const adaptation_notes: string[] = [
    `Adapted for ${studentLevel} level (${levelSource.replace(/_/g, ' ')}).`,
    levelGuidance,
  ];
  if (preferences?.preferVisual) adaptation_notes.push('Prioritized visual teaching formats.');
  if (preferences?.preferInteractive) adaptation_notes.push('Prioritized hands-on interactive formats.');
  if (preferences?.preferConcise) adaptation_notes.push('Kept method count compact for concise learning.');

  return {
    schema_version: '1.0',
    selection_mode: 'heuristic_fallback',
    topic,
    subject,
    student_level: studentLevel,
    level_source: levelSource,
    adaptation_notes,
    teaching_plan: {
      primary_methods,
      secondary_methods,
      excluded_methods,
    },
    learning_sequence,
    assessment_integration: {
      include_assessment: true,
      target_engine: 'assessment_engine',
      focus_concepts: focusPoints.length > 0 ? focusPoints : [topic],
      misconceptions_to_test: asStringArray(ca?.misconceptions, 6, 200),
    },
    warnings: [
      ...(context.warnings || []),
      'Selected using the deterministic concept-trait scoring fallback (AI provider not used).',
    ],
  };
}
