/**
 * LabTouch — Deterministic Activity Evaluator, Intelligent Feedback,
 * Adaptive Difficulty, and Progress Tracking Store.
 *
 * ZERO eval() / new Function().
 * - Uses compileNamedExpression for simulation_challenge formula checks.
 * - Never changes difficulty on a single wrong answer; evaluates rolling accuracy.
 * - Tracks per-session progress in bounded memory (zero duplicate DB/auth).
 */

import { compileNamedExpression } from '../../js/safe-math.js';
import { type StudentLevel } from '../teaching/types.js';
import {
  type ActivityItem,
  type ActivityType,
  type EvaluateActivityRequest,
  type EvaluationResult,
  type EvaluationStatus,
  type ProgressHistoryEntry,
  type StudentProgressSummary,
  type TopicProgressEntry,
} from './types.js';

const MAX_SESSIONS = 100;
const MAX_HISTORY = 40;

interface InternalSession {
  session_id: string;
  current_difficulty: StudentLevel;
  current_streak: number;
  best_streak: number;
  total_score: number;
  max_possible_score: number;
  correct_count: number;
  partial_count: number;
  incorrect_count: number;
  topics: Map<string, TopicProgressEntry>;
  history: ProgressHistoryEntry[];
  updated_at: number;
}

const sessions = new Map<string, InternalSession>();

function normalizeSessionId(raw: unknown): string {
  if (typeof raw !== 'string') return 'default';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || 'default';
}

function getOrCreateSession(sessionId: string, defaultDifficulty: StudentLevel = 'beginner'): InternalSession {
  let s = sessions.get(sessionId);
  if (!s) {
    if (sessions.size >= MAX_SESSIONS) {
      let oldestKey: string | null = null;
      let oldestTime = Infinity;
      for (const [k, v] of sessions.entries()) {
        if (v.updated_at < oldestTime) {
          oldestTime = v.updated_at;
          oldestKey = k;
        }
      }
      if (oldestKey) sessions.delete(oldestKey);
    }
    s = {
      session_id: sessionId,
      current_difficulty: defaultDifficulty,
      current_streak: 0,
      best_streak: 0,
      total_score: 0,
      max_possible_score: 0,
      correct_count: 0,
      partial_count: 0,
      incorrect_count: 0,
      topics: new Map(),
      history: [],
      updated_at: Date.now(),
    };
    sessions.set(sessionId, s);
  }
  s.updated_at = Date.now();
  return s;
}

export function resetProgressSession(sessionId: unknown): void {
  sessions.delete(normalizeSessionId(sessionId));
}

function normText(s: unknown): string {
  return String(s ?? '')
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'`]+$/g, '')
    .replace(/\s+/g, ' ');
}

function computeMilestones(s: InternalSession): string[] {
  const done = s.correct_count + s.partial_count + s.incorrect_count;
  const out: string[] = [];
  if (done >= 1) out.push('First Step');
  if (done >= 5) out.push('Curious Explorer (5+)');
  if (done >= 10) out.push('Practice Pro (10+)');
  if (s.best_streak >= 3) out.push('Hot Streak (3 in a row)');
  if (s.best_streak >= 5) out.push('Unstoppable (5 streak)');
  if (done >= 4 && s.max_possible_score > 0 && s.total_score / s.max_possible_score >= 0.85) {
    out.push('Topic Master (85%+)');
  }
  if (s.topics.size >= 3) out.push('Multi-Subject Learner');
  return out;
}

function computeAdaptiveDifficulty(
  current: StudentLevel,
  history: ProgressHistoryEntry[],
): { recommended: StudentLevel; changed: boolean; reason: string } {
  const order: StudentLevel[] = ['beginner', 'intermediate', 'advanced'];
  const idx = Math.max(0, order.indexOf(current));
  const recent = history.slice(-5);

  if (recent.length < 3) {
    return {
      recommended: current,
      changed: false,
      reason: `Need at least 3 attempts before adjusting difficulty (currently ${recent.length}/3).`,
    };
  }

  const recentScore = recent.reduce((acc, h) => acc + h.score, 0);
  const recentMax = recent.reduce((acc, h) => acc + h.max_score, 0) || 1;
  const recentAcc = recentScore / recentMax;
  const lastThree = recent.slice(-3);
  const allThreeCorrect = lastThree.every((h) => h.status === 'correct');
  const lastTwoWrong = recent.slice(-2).every((h) => h.status === 'incorrect');

  if ((allThreeCorrect || recentAcc >= 0.85) && idx < order.length - 1) {
    const next = order[idx + 1];
    return {
      recommended: next,
      changed: true,
      reason: `Strong recent accuracy (${Math.round(recentAcc * 100)}%) — stepping up from ${current} to ${next}!`,
    };
  }

  if ((recentAcc <= 0.45 && lastTwoWrong) && idx > 0) {
    const prev = order[idx - 1];
    return {
      recommended: prev,
      changed: true,
      reason: `Recent accuracy dipped to ${Math.round(recentAcc * 100)}% across multiple items — shifting to ${prev} with extra hints.`,
    };
  }

  return {
    recommended: current,
    changed: false,
    reason: `Keeping ${current} level while you build consistency (${Math.round(recentAcc * 100)}% recent accuracy).`,
  };
}

function buildSummary(s: InternalSession): StudentProgressSummary {
  const totalDone = s.correct_count + s.partial_count + s.incorrect_count;
  const accuracyPct =
    s.max_possible_score > 0 ? Math.round((s.total_score / s.max_possible_score) * 100) : 0;

  const topicsArr = [...s.topics.values()];
  const strengths = topicsArr.filter((t) => t.completed >= 1 && t.accuracy_pct >= 75).map((t) => t.topic);
  const needsImp = topicsArr.filter((t) => t.completed >= 1 && t.accuracy_pct < 60).map((t) => t.topic);

  const lastEntry = s.history[s.history.length - 1];
  const recommendedType: ActivityType =
    lastEntry?.status === 'incorrect'
      ? 'fill_blank'
      : s.current_difficulty === 'advanced'
        ? 'problem_solving'
        : s.current_difficulty === 'intermediate'
          ? 'scenario'
          : 'matching';

  const weakTopic = needsImp[0] || lastEntry?.topic || null;
  const recReason =
    needsImp.length > 0
      ? `Revisit "${needsImp[0]}" with a guided activity to boost confidence.`
      : `Continue practicing at ${s.current_difficulty} difficulty with an applied ${recommendedType.replace(/_/g, ' ')} challenge.`;

  return {
    session_id: s.session_id,
    total_completed: totalDone,
    correct_count: s.correct_count,
    partial_count: s.partial_count,
    incorrect_count: s.incorrect_count,
    total_score: Math.round(s.total_score * 10) / 10,
    max_possible_score: s.max_possible_score,
    accuracy_pct: accuracyPct,
    current_streak: s.current_streak,
    best_streak: s.best_streak,
    current_difficulty: s.current_difficulty,
    milestones: computeMilestones(s),
    topics_practiced: topicsArr,
    strengths,
    needs_improvement: needsImp,
    recommended_next_activity: {
      activity_type: recommendedType,
      difficulty: s.current_difficulty,
      topic: weakTopic,
      reason: recReason,
    },
    recent_history: s.history.slice(-10).reverse(),
  };
}

export function getActivityProgress(sessionIdRaw: unknown): StudentProgressSummary {
  const s = getOrCreateSession(normalizeSessionId(sessionIdRaw));
  return buildSummary(s);
}

/**
 * Evaluate a single activity submission deterministically.
 */
export function evaluateActivitySubmission(req: EvaluateActivityRequest): EvaluationResult {
  const activity = req.activity;
  const response = req.response;
  const attemptNumber =
    typeof req.attemptNumber === 'number' && Number.isInteger(req.attemptNumber) && req.attemptNumber >= 1
      ? req.attemptNumber
      : 1;
  const maxScore = activity.scoring?.points || 10;
  const allowPartial = activity.scoring?.allow_partial ?? true;

  let fraction = 0; // 0..1
  const details: string[] = [];

  switch (activity.activity_type) {
    case 'mcq_single':
    case 'puzzle': {
      if (Array.isArray(activity.options) && activity.options.length > 0) {
        const picked = typeof response === 'number' ? response : Number(response);
        const correctIdx = activity.correct_index ?? 0;
        if (picked === correctIdx) {
          fraction = 1;
          details.push(`Selected "${activity.options[picked]}" — matches the verified answer.`);
        } else {
          fraction = 0;
          details.push(`Selected "${activity.options[picked] ?? 'none'}". Review why the target rule favours another option.`);
        }
      } else {
        const accepted = (activity.accepted_answers || []).map(normText);
        const ans = normText(response);
        if (ans && accepted.includes(ans)) {
          fraction = 1;
          details.push(`"${String(response).trim()}" matches the expected answer.`);
        } else {
          fraction = 0;
          details.push(`"${String(response ?? '').trim() || '(blank)'}" did not match the expected solution.`);
        }
      }
      break;
    }

    case 'scenario': {
      const picked = typeof response === 'number' ? response : Number(response);
      const validSet = new Set(
        activity.valid_option_indices?.length ? activity.valid_option_indices : [activity.correct_index ?? 0],
      );
      if (validSet.has(picked)) {
        fraction = 1;
        details.push(
          validSet.size > 1
            ? `Sound decision! This scenario accepts ${validSet.size} valid approaches, and yours works well.`
            : `Great choice — "${activity.options?.[picked] ?? ''}" directly addresses the scenario.`,
        );
      } else {
        fraction = 0;
        details.push(`That option misses a key constraint in the scenario. Compare the trade-offs carefully.`);
      }
      break;
    }

    case 'mcq_multi': {
      const pickedArr = Array.isArray(response)
        ? [...new Set(response.map((n) => Number(n)).filter((n) => Number.isInteger(n)))]
        : [];
      const correctSet = new Set(activity.correct_indices || []);
      let hits = 0;
      let falsePos = 0;
      for (const p of pickedArr) {
        if (correctSet.has(p)) hits++;
        else falsePos++;
      }
      const rawFrac = correctSet.size > 0 ? Math.max(0, (hits - falsePos * 0.5) / correctSet.size) : 0;
      fraction = rawFrac >= 0.99 ? 1 : allowPartial ? rawFrac : 0;
      details.push(`${hits}/${correctSet.size} correct option(s) selected${falsePos > 0 ? `, ${falsePos} extra incorrect` : ''}.`);
      break;
    }

    case 'fill_blank': {
      const blanks = activity.blanks || [];
      const respObj =
        response && typeof response === 'object' && !Array.isArray(response)
          ? (response as Record<string, unknown>)
          : {};
      let okCount = 0;
      for (const b of blanks) {
        const rawUser = respObj[b.id];
        const userNorm = normText(rawUser);
        const userNum = Number(String(rawUser ?? '').trim());
        const matched = b.accepted_answers.some((acc) => {
          if (userNorm === normText(acc)) return true;
          const accNum = Number(acc);
          if (
            b.numeric_tolerance !== null &&
            b.numeric_tolerance !== undefined &&
            Number.isFinite(userNum) &&
            Number.isFinite(accNum)
          ) {
            return Math.abs(userNum - accNum) <= b.numeric_tolerance;
          }
          return false;
        });
        if (matched) {
          okCount++;
          details.push(`Blank "${b.id}": Correct (${String(rawUser).trim()}).`);
        } else {
          details.push(`Blank "${b.id}": "${String(rawUser ?? '').trim() || '(empty)'}" needs another look.`);
        }
      }
      fraction = blanks.length > 0 ? (okCount === blanks.length ? 1 : allowPartial ? okCount / blanks.length : 0) : 0;
      break;
    }

    case 'matching': {
      const pairs = activity.pairs || [];
      const respObj =
        response && typeof response === 'object' && !Array.isArray(response)
          ? (response as Record<string, unknown>)
          : {};
      let hits = 0;
      for (const p of pairs) {
        const pickedRight = normText(respObj[p.id]);
        if (pickedRight && pickedRight === normText(p.right)) {
          hits++;
          details.push(`✓ ${p.left} → ${p.right}`);
        } else {
          details.push(`✗ ${p.left} — check its partner again.`);
        }
      }
      fraction = pairs.length > 0 ? (hits === pairs.length ? 1 : allowPartial ? hits / pairs.length : 0) : 0;
      break;
    }

    case 'ordering': {
      const expected = activity.correct_order || [];
      const userOrder = Array.isArray(response) ? response.map((x) => String(x)) : [];
      let inPlace = 0;
      for (let i = 0; i < expected.length; i++) {
        if (normText(userOrder[i]) === normText(expected[i])) inPlace++;
      }
      fraction =
        expected.length > 0
          ? inPlace === expected.length
            ? 1
            : allowPartial
              ? inPlace / expected.length
              : 0
          : 0;
      details.push(`${inPlace} of ${expected.length} step(s) are in the exact right position.`);
      break;
    }

    case 'drag_drop_classify': {
      const cards = activity.cards || [];
      const respObj =
        response && typeof response === 'object' && !Array.isArray(response)
          ? (response as Record<string, unknown>)
          : {};
      let hits = 0;
      for (const c of cards) {
        const pickedCat = normText(respObj[c.id]);
        if (pickedCat && pickedCat === normText(c.correct_category)) {
          hits++;
          details.push(`✓ "${c.label}" belongs in ${c.correct_category}.`);
        } else {
          details.push(`✗ "${c.label}" — rethink which category fits best.`);
        }
      }
      fraction = cards.length > 0 ? (hits === cards.length ? 1 : allowPartial ? hits / cards.length : 0) : 0;
      break;
    }

    case 'diagram_label': {
      const targets = activity.targets || [];
      const respObj =
        response && typeof response === 'object' && !Array.isArray(response)
          ? (response as Record<string, unknown>)
          : {};
      let hits = 0;
      for (const tgt of targets) {
        const picked = normText(respObj[tgt.id]);
        if (picked && picked === normText(tgt.correct_label)) {
          hits++;
          details.push(`✓ ${tgt.clue} → ${tgt.correct_label}`);
        } else {
          details.push(`✗ ${tgt.clue} — review this part's function.`);
        }
      }
      fraction = targets.length > 0 ? (hits === targets.length ? 1 : allowPartial ? hits / targets.length : 0) : 0;
      break;
    }

    case 'problem_solving': {
      if (typeof activity.expected_numeric === 'number' && Number.isFinite(activity.expected_numeric)) {
        const num = Number(String(response ?? '').trim());
        const tol = activity.numeric_tolerance ?? 0.05;
        if (Number.isFinite(num) && Math.abs(num - activity.expected_numeric) <= tol) {
          fraction = 1;
          details.push(`Numeric answer ${num} is within ±${tol} of the verified result ${activity.expected_numeric}.`);
        } else {
          fraction = 0;
          details.push(`Got "${String(response ?? '').trim() || '(blank)'}". Double-check your steps and units.`);
        }
      } else if (Array.isArray(activity.options) && activity.options.length > 0 && typeof response === 'number') {
        const ci = activity.correct_index ?? 0;
        fraction = response === ci ? 1 : 0;
        details.push(fraction === 1 ? 'Selected the verified solution.' : 'That solution step misses an important rule.');
      } else if (activity.accepted_answers?.length) {
        const userNorm = normText(response);
        const match = activity.accepted_answers.some((a) => normText(a) === userNorm);
        if (match) {
          fraction = 1;
          details.push('Matches the accepted solution.');
        } else if (activity.rubric_keywords?.length && userNorm) {
          const hitKw = activity.rubric_keywords.filter((kw) => userNorm.includes(normText(kw)));
          fraction = hitKw.length > 0 ? Math.min(0.9, hitKw.length / activity.rubric_keywords.length) : 0;
          details.push(`Matched ${hitKw.length}/${activity.rubric_keywords.length} key reasoning concepts.`);
        } else {
          details.push('Compare your approach with the hint and try again.');
        }
      } else if (activity.rubric_keywords?.length) {
        const userNorm = normText(response);
        const hitKw = activity.rubric_keywords.filter((kw) => userNorm.includes(normText(kw)));
        fraction = hitKw.length / activity.rubric_keywords.length;
        details.push(`Rubric check: covered ${hitKw.length}/${activity.rubric_keywords.length} required concept(s).`);
      }
      break;
    }

    case 'simulation_challenge': {
      const cfg = activity.sim_challenge;
      if (cfg) {
        let achieved = NaN;
        if (cfg.formula && response && typeof response === 'object' && !Array.isArray(response)) {
          const rObj = response as Record<string, number>;
          const compiled = compileNamedExpression(
            cfg.formula,
            (cfg.mini_variables || []).map((v) => v.id),
          );
          if (compiled) {
            achieved = compiled(rObj);
          }
        } else if (typeof response === 'number' && Number.isFinite(response)) {
          achieved = response;
        } else if (response && typeof response === 'object' && !Array.isArray(response)) {
          const rObj = response as Record<string, unknown>;
          achieved = Number(rObj.achieved ?? rObj[cfg.target_output_id]);
        }
        if (Number.isFinite(achieved) && Math.abs(achieved - cfg.target_value) <= cfg.tolerance) {
          fraction = 1;
          details.push(
            `Target reached! ${cfg.target_label} = ${achieved.toFixed(2)} ${cfg.unit || ''} (goal: ${cfg.target_value} ± ${cfg.tolerance}).`,
          );
        } else {
          fraction = 0;
          details.push(
            `Current ${cfg.target_label}: ${Number.isFinite(achieved) ? achieved.toFixed(2) : '—'} ${cfg.unit || ''}. Adjust variables to hit ${cfg.target_value} ± ${cfg.tolerance}.`,
          );
        }
      }
      break;
    }
  }

  const status: EvaluationStatus = fraction >= 0.99 ? 'correct' : fraction >= 0.34 ? 'partial' : 'incorrect';
  const score = Math.round(fraction * maxScore * 10) / 10;

  // Intelligent teaching feedback (never just "Correct" or "Wrong")
  const feedbackTitle =
    status === 'correct'
      ? 'Great understanding!'
      : status === 'partial'
        ? 'Almost there — strong partial progress!'
        : 'Good attempt — let’s learn from this one';

  const feedbackMessage =
    status === 'correct'
      ? `You earned ${score}/${maxScore} points. ${activity.explanation}`
      : status === 'partial'
        ? `You earned ${score}/${maxScore} points because some parts are right. Review the items marked ✗ and use the hint to complete the rest.`
        : `Not quite yet (${score}/${maxScore} points). ${activity.misconception_note || 'Check the hint below and try one more time!'}`;

  // Update session progress + rolling adaptive difficulty
  const sessionId = normalizeSessionId(req.sessionId);
  const startDiff =
    req.currentDifficulty === 'intermediate' || req.currentDifficulty === 'advanced'
      ? req.currentDifficulty
      : activity.difficulty || 'beginner';
  const session = getOrCreateSession(sessionId, startDiff);
  const prevDiff = session.current_difficulty;

  if (status === 'correct') {
    session.correct_count++;
    session.current_streak++;
    if (session.current_streak > session.best_streak) session.best_streak = session.current_streak;
  } else if (status === 'partial') {
    session.partial_count++;
    session.current_streak = 0;
  } else {
    session.incorrect_count++;
    session.current_streak = 0;
  }

  session.total_score += score;
  session.max_possible_score += maxScore;

  // Topic stats
  const tKey = activity.topic || 'General';
  const prevTopic = session.topics.get(tKey) || {
    topic: tKey,
    subject: activity.subject || null,
    completed: 0,
    correct: 0,
    partial: 0,
    incorrect: 0,
    accuracy_pct: 0,
    last_difficulty: activity.difficulty,
  };
  prevTopic.completed++;
  if (status === 'correct') prevTopic.correct++;
  else if (status === 'partial') prevTopic.partial++;
  else prevTopic.incorrect++;
  prevTopic.accuracy_pct = Math.round(((prevTopic.correct + prevTopic.partial * 0.5) / prevTopic.completed) * 100);
  prevTopic.last_difficulty = activity.difficulty;
  session.topics.set(tKey, prevTopic);

  session.history.push({
    activity_id: activity.activity_id,
    topic: activity.topic,
    activity_type: activity.activity_type,
    status,
    score,
    max_score: maxScore,
    difficulty: activity.difficulty,
    attempt_number: attemptNumber,
    timestamp: new Date().toISOString(),
  });
  if (session.history.length > MAX_HISTORY) session.history.shift();

  const diffUpdate = computeAdaptiveDifficulty(prevDiff, session.history);
  session.current_difficulty = diffUpdate.recommended;

  return {
    activity_id: activity.activity_id,
    activity_type: activity.activity_type,
    topic: activity.topic,
    status,
    score,
    max_score: maxScore,
    accuracy: Math.round(fraction * 100),
    attempt_number: attemptNumber,
    feedback_title: feedbackTitle,
    feedback_message: feedbackMessage,
    hint: status === 'correct' ? null : activity.hint,
    explanation: activity.explanation,
    misconception_note: status === 'correct' ? null : activity.misconception_note || null,
    allow_retry: status !== 'correct' && (activity.scoring?.allow_retry ?? true),
    details,
    difficulty_update: {
      previous: prevDiff,
      recommended: diffUpdate.recommended,
      changed: diffUpdate.changed,
      reason: diffUpdate.reason,
    },
    progress: buildSummary(session),
  };
}
