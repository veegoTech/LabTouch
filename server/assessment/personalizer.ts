/**
 * LabTouch — Learning Gap Detection, Multi-Signal Adaptive Difficulty & Recommendations
 */

import { type StudentLevel } from '../teaching/types.js';
import {
  type AssessmentResult,
  type ConceptPerformance,
  type DifficultyPerformance,
  type LearningRecommendation,
  type MasteryStatus,
  type QuestionEvaluation,
  type StudentLearningProfile,
  type SubmissionAttemptRecord,
} from './types.js';

export function analyzePerformance(
  assessment: AssessmentResult,
  results: QuestionEvaluation[],
): {
  conceptPerformance: ConceptPerformance[];
  difficultyPerformance: DifficultyPerformance[];
  masteredObjectives: string[];
  learningGaps: string[];
} {
  const objLabels = new Map(assessment.learning_objectives.map((o) => [o.id, o.label]));
  const conceptMap = new Map<string, { objective_id: string; earned: number; possible: number; count: number }>();
  const diffMap = new Map<StudentLevel, { earned: number; possible: number; count: number }>();

  for (const r of results) {
    const ck = `${r.objective_id}::${r.concept_tag}`;
    const c = conceptMap.get(ck) || { objective_id: r.objective_id, earned: 0, possible: 0, count: 0 };
    c.earned += r.score;
    c.possible += r.max_marks;
    c.count += 1;
    conceptMap.set(ck, c);

    const d = diffMap.get(r.difficulty) || { earned: 0, possible: 0, count: 0 };
    d.earned += r.score;
    d.possible += r.max_marks;
    d.count += 1;
    diffMap.set(r.difficulty, d);
  }

  const conceptPerformance: ConceptPerformance[] = [];
  const masteredObjectives: string[] = [];
  const learningGaps: string[] = [];

  for (const [ck, c] of conceptMap.entries()) {
    const conceptTag = ck.split('::')[1] || ck;
    const pct = c.possible > 0 ? Math.round((c.earned / c.possible) * 100) : 0;
    const status: MasteryStatus = pct >= 80 ? 'mastered' : pct >= 50 ? 'needs_improvement' : 'not_yet_mastered';
    conceptPerformance.push({
      concept_tag: conceptTag,
      objective_id: c.objective_id,
      objective_label: objLabels.get(c.objective_id) || conceptTag,
      earned: Math.round(c.earned * 10) / 10,
      possible: c.possible,
      accuracy_pct: pct,
      status,
      questions_count: c.count,
    });
    if (status === 'mastered') masteredObjectives.push(conceptTag);
    else learningGaps.push(conceptTag);
  }

  const difficultyPerformance: DifficultyPerformance[] = (['beginner', 'intermediate', 'advanced'] as StudentLevel[])
    .filter((lvl) => diffMap.has(lvl))
    .map((lvl) => {
      const d = diffMap.get(lvl)!;
      return {
        difficulty: lvl,
        earned: Math.round(d.earned * 10) / 10,
        possible: d.possible,
        accuracy_pct: d.possible > 0 ? Math.round((d.earned / d.possible) * 100) : 0,
        count: d.count,
      };
    });

  return { conceptPerformance, difficultyPerformance, masteredObjectives, learningGaps };
}

/**
 * Multi-signal Adaptive Difficulty Engine.
 * Considers recent accuracy, consistency across attempts, hints used, and previous level.
 * NEVER adjusts difficulty on a single attempt alone.
 */
export function computeMultiSignalDifficulty(
  profile: StudentLearningProfile,
  currentAttemptPct: number,
  hintsUsed: number,
): SubmissionAttemptRecord['adaptive_difficulty'] {
  const order: StudentLevel[] = ['beginner', 'intermediate', 'advanced'];
  const prev = profile.current_difficulty;
  const idx = Math.max(0, order.indexOf(prev));

  const recentPcts = [...profile.history.slice(-4).map((h) => h.percentage), currentAttemptPct];
  const recentHints = profile.history.slice(-2).reduce((s, h) => s + h.hints_used, 0) + hintsUsed;
  const avgPct = Math.round(recentPcts.reduce((a, b) => a + b, 0) / recentPcts.length);

  // Consistency = 100 - avg absolute deviation
  const avgDev = recentPcts.reduce((s, p) => s + Math.abs(p - avgPct), 0) / recentPcts.length;
  const consistency = Math.max(0, Math.round(100 - avgDev));

  if (recentPcts.length < 2) {
    return {
      previous: prev,
      recommended: prev,
      changed: false,
      reason: `Completed ${recentPcts.length} attempt — gathering at least 2 attempts before adjusting difficulty.`,
      signals: { recent_accuracy_pct: avgPct, hints_used: recentHints, consistency, attempts_considered: recentPcts.length },
    };
  }

  if (avgPct >= 82 && recentHints <= 2 && consistency >= 65 && idx < order.length - 1) {
    const next = order[idx + 1];
    return {
      previous: prev,
      recommended: next,
      changed: true,
      reason: `Consistently strong performance (${avgPct}% avg accuracy, low hint reliance) — stepping up from ${prev} to ${next}.`,
      signals: { recent_accuracy_pct: avgPct, hints_used: recentHints, consistency, attempts_considered: recentPcts.length },
    };
  }

  const lastTwoLow = recentPcts.slice(-2).every((p) => p < 50);
  if ((avgPct < 50 || lastTwoLow) && idx > 0) {
    const next = order[idx - 1];
    return {
      previous: prev,
      recommended: next,
      changed: true,
      reason: `Recent results show struggle (${avgPct}% avg accuracy across ${recentPcts.length} attempts) — shifting to ${next} with guided review.`,
      signals: { recent_accuracy_pct: avgPct, hints_used: recentHints, consistency, attempts_considered: recentPcts.length },
    };
  }

  return {
    previous: prev,
    recommended: prev,
    changed: false,
    reason: `Holding at ${prev} level (${avgPct}% avg accuracy, ${consistency}% consistency).`,
    signals: { recent_accuracy_pct: avgPct, hints_used: recentHints, consistency, attempts_considered: recentPcts.length },
  };
}

export function buildRecommendationsForGaps(
  topic: string,
  gaps: ConceptPerformance[],
  recommendedDifficulty: StudentLevel,
  overallPct: number,
): LearningRecommendation[] {
  const recs: LearningRecommendation[] = [];
  const notMastered = gaps.filter((g) => g.status === 'not_yet_mastered');
  const improving = gaps.filter((g) => g.status === 'needs_improvement');

  if (notMastered.length > 0) {
    const primary = notMastered[0];
    recs.push({
      id: `rec_exp_${primary.concept_tag}`,
      action: 'review_explanation',
      target_engine: 'explanation',
      topic,
      concept_tag: primary.concept_tag,
      difficulty: 'beginner',
      priority: 'high',
      title: `Review explanation: ${primary.concept_tag}`,
      reason: `Scored ${primary.accuracy_pct}% on "${primary.objective_label}". A clear visual explanation will close this gap.`,
    });
    recs.push({
      id: `rec_vid_${primary.concept_tag}`,
      action: 'watch_video',
      target_engine: 'video',
      topic,
      concept_tag: primary.concept_tag,
      difficulty: 'beginner',
      priority: 'high',
      title: `Watch visual explainer on ${topic}`,
      reason: `Reinforce "${primary.concept_tag}" through narrated scenes and captions.`,
    });
    recs.push({
      id: `rec_seq_${primary.concept_tag}`,
      action: 'step_by_step',
      target_engine: 'sequence',
      topic,
      concept_tag: primary.concept_tag,
      difficulty: 'beginner',
      priority: 'medium',
      title: `Walk through ${topic} step by step`,
      reason: `Break down "${primary.concept_tag}" into smaller manageable steps.`,
    });
  }

  if (improving.length > 0) {
    const g = improving[0];
    recs.push({
      id: `rec_act_${g.concept_tag}`,
      action: 'practice_activity',
      target_engine: 'activity',
      topic,
      concept_tag: g.concept_tag,
      difficulty: recommendedDifficulty,
      priority: 'medium',
      title: `Practice activity: ${g.concept_tag}`,
      reason: `Scored ${g.accuracy_pct}% — active practice will turn "${g.concept_tag}" into mastery.`,
    });
    recs.push({
      id: `rec_sim_${g.concept_tag}`,
      action: 'try_simulation',
      target_engine: 'simulation',
      topic,
      concept_tag: g.concept_tag,
      difficulty: recommendedDifficulty,
      priority: 'low',
      title: `Explore ${topic} interactively`,
      reason: `Manipulate live variables to deepen intuition around "${g.concept_tag}".`,
    });
  }

  if (notMastered.length === 0 && improving.length === 0 && overallPct >= 80) {
    recs.push({
      id: 'rec_next_topic',
      action: 'next_topic',
      target_engine: 'assessment',
      topic,
      concept_tag: null,
      difficulty: recommendedDifficulty,
      priority: 'low',
      title: `Ready to advance beyond ${topic}!`,
      reason: `You achieved ${overallPct}% and mastered every tested learning objective.`,
    });
  } else {
    recs.push({
      id: 'rec_retake',
      action: 'retake_assessment',
      target_engine: 'assessment',
      topic,
      concept_tag: gaps[0]?.concept_tag || null,
      difficulty: recommendedDifficulty,
      priority: overallPct < 60 ? 'high' : 'medium',
      title: `Take a focused Revision Assessment`,
      reason: `Re-test your weak areas to confirm improvement over time.`,
    });
  }

  return recs.slice(0, 5);
}

export function buildProfileRecommendations(profile: StudentLearningProfile): LearningRecommendation[] {
  if (profile.total_attempts === 0) {
    return [
      {
        id: 'rec_first_asmt',
        action: 'retake_assessment',
        target_engine: 'assessment',
        topic: 'Any topic',
        concept_tag: null,
        difficulty: profile.current_difficulty,
        priority: 'high',
        title: 'Take your first quick check-in assessment',
        reason: 'We need at least one completed assessment to detect strengths and learning gaps accurately.',
      },
    ];
  }

  const last = profile.history[profile.history.length - 1];
  if (last?.recommendations?.length) return last.recommendations;

  return buildRecommendationsForGaps(
    last?.topic || 'General',
    (last?.concept_performance || []).filter((c) => c.status !== 'mastered'),
    profile.current_difficulty,
    profile.overall_accuracy_pct ?? 0,
  );
}
