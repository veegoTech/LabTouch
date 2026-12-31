/**
 * LabTouch — Persistent JSON Learning Profile & Assessment History Store
 *
 * Uses atomic writes to `data/learning-store.json` (gitignored, zero DB deps)
 * so student profiles and assessment history persist across server restarts.
 * Enforces strict per-studentId isolation (Student A never sees Student B).
 */

import fs from 'node:fs';
import path from 'node:path';
import { type StudentLevel } from '../teaching/types.js';
import {
  type StudentLearningProfile,
  type SubmissionAttemptRecord,
  type TopicMasteryRecord,
} from './types.js';

const DEFAULT_STORE_PATH = process.env.LEARNING_STORE_PATH
  ? path.resolve(process.env.LEARNING_STORE_PATH)
  : process.env.VERCEL
    ? path.join('/tmp', 'learning-store.json')
    : path.resolve(process.cwd(), 'data', 'learning-store.json');
const MAX_HISTORY_PER_STUDENT = 50;

let activeStorePath = DEFAULT_STORE_PATH;

interface StoreShape {
  version: '1.0';
  profiles: Record<string, StudentLearningProfile>;
}

export function setStorePathForTesting(customPath: string | null): void {
  activeStorePath = customPath || DEFAULT_STORE_PATH;
}

export function sanitizeStudentId(raw: unknown): string {
  if (typeof raw !== 'string') return 'default_student';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned.length >= 2 ? cleaned : 'default_student';
}

function readStore(): StoreShape {
  try {
    if (!fs.existsSync(activeStorePath)) return { version: '1.0', profiles: {} };
    const text = fs.readFileSync(activeStorePath, 'utf-8');
    const parsed = JSON.parse(text) as Partial<StoreShape>;
    if (parsed && typeof parsed.profiles === 'object' && parsed.profiles) {
      return { version: '1.0', profiles: parsed.profiles };
    }
  } catch {
    // Corrupted file fallback
  }
  return { version: '1.0', profiles: {} };
}

function writeStore(store: StoreShape): void {
  const dir = path.dirname(activeStorePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${activeStorePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmpPath, activeStorePath);
}

function emptyProfile(studentId: string, defaultLevel: StudentLevel = 'beginner'): StudentLearningProfile {
  const now = new Date().toISOString();
  return {
    student_id: studentId,
    created_at: now,
    updated_at: now,
    current_difficulty: defaultLevel,
    topics_studied: [],
    topics_completed: [],
    topics_mastered: [],
    topic_records: {},
    total_attempts: 0,
    total_correct: 0,
    total_partial: 0,
    total_incorrect: 0,
    total_time_seconds: 0,
    overall_accuracy_pct: null, // Honest null when zero attempts exist
    objectives_mastered: [],
    weak_concepts: [],
    current_streak: 0,
    best_streak: 0,
    accuracy_trend: [],
    history: [],
  };
}

export function getOrCreateProfile(studentIdRaw: unknown): StudentLearningProfile {
  const sid = sanitizeStudentId(studentIdRaw);
  const store = readStore();
  if (!store.profiles[sid]) {
    store.profiles[sid] = emptyProfile(sid);
    writeStore(store);
  }
  return store.profiles[sid];
}

export function saveAttemptToProfile(
  studentIdRaw: unknown,
  record: SubmissionAttemptRecord,
): StudentLearningProfile {
  const sid = sanitizeStudentId(studentIdRaw);
  const store = readStore();
  const profile = store.profiles[sid] || emptyProfile(sid);

  profile.updated_at = new Date().toISOString();
  profile.total_attempts += 1;
  profile.total_correct += record.correct_count;
  profile.total_partial += record.partial_count;
  profile.total_incorrect += record.incorrect_count;
  profile.total_time_seconds += record.time_taken_seconds;
  profile.current_difficulty = record.adaptive_difficulty.recommended;

  // Streak across assessments with >= 60%
  if (record.percentage >= 60) {
    profile.current_streak += 1;
    if (profile.current_streak > profile.best_streak) profile.best_streak = profile.current_streak;
  } else {
    profile.current_streak = 0;
  }

  // Update topic mastery honestly (attempted vs completed vs mastered)
  const existingTopic: TopicMasteryRecord = profile.topic_records[record.topic] || {
    topic: record.topic,
    subject: record.subject,
    status: 'attempted',
    attempts: 0,
    best_pct: 0,
    latest_pct: 0,
    total_time_seconds: 0,
    last_practiced_at: record.submitted_at,
    weak_concepts: [],
    mastered_concepts: [],
  };
  existingTopic.attempts += 1;
  existingTopic.latest_pct = record.percentage;
  existingTopic.best_pct = Math.max(existingTopic.best_pct, record.percentage);
  existingTopic.total_time_seconds += record.time_taken_seconds;
  existingTopic.last_practiced_at = record.submitted_at;
  existingTopic.weak_concepts = record.learning_gaps;
  existingTopic.mastered_concepts = record.mastered_objectives;
  existingTopic.status =
    existingTopic.best_pct >= 80 && record.learning_gaps.length === 0
      ? 'mastered'
      : existingTopic.attempts >= 1
        ? 'completed'
        : 'attempted';
  profile.topic_records[record.topic] = existingTopic;

  const allTopics = Object.values(profile.topic_records);
  profile.topics_studied = allTopics.map((t) => t.topic);
  profile.topics_completed = allTopics.filter((t) => t.status === 'completed' || t.status === 'mastered').map((t) => t.topic);
  profile.topics_mastered = allTopics.filter((t) => t.status === 'mastered').map((t) => t.topic);

  // Merge objectives mastered & weak concepts across profile
  const masteredSet = new Set(profile.objectives_mastered);
  const weakSet = new Set(profile.weak_concepts);
  for (const m of record.mastered_objectives) {
    masteredSet.add(m);
    weakSet.delete(m);
  }
  for (const w of record.learning_gaps) {
    if (!masteredSet.has(w)) weakSet.add(w);
  }
  profile.objectives_mastered = [...masteredSet].slice(-50);
  profile.weak_concepts = [...weakSet].slice(-30);

  profile.history.push(record);
  if (profile.history.length > MAX_HISTORY_PER_STUDENT) {
    profile.history = profile.history.slice(-MAX_HISTORY_PER_STUDENT);
  }

  profile.accuracy_trend = profile.history.slice(-12).map((h, i) => ({
    label: `#${i + 1}`,
    topic: h.topic,
    percentage: h.percentage,
    submitted_at: h.submitted_at,
  }));

  const earnedSum = profile.history.reduce((s, h) => s + h.total_score, 0);
  const possibleSum = profile.history.reduce((s, h) => s + h.max_score, 0);
  profile.overall_accuracy_pct = possibleSum > 0 ? Math.round((earnedSum / possibleSum) * 100) : null;

  store.profiles[sid] = profile;
  writeStore(store);
  return profile;
}
