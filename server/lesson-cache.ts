/**
 * LabTouch — Persistent Shared Lesson Cache (0 AI Tokens for Repeat Topics!)
 *
 * Lets a whole school share every generated lesson safely:
 *  - L1: In-memory LRU Map (<1ms lookup)
 *  - L2: Atomic JSON file (data/lesson-cache.json locally, /tmp/lesson-cache.json on Vercel,
 *        or custom LESSON_CACHE_PATH) so cached lessons survive server restarts.
 *  - Privacy-safe: ONLY text-only deterministic lessons are cached (never binary PDF/image uploads).
 */

import fs from 'node:fs';
import path from 'node:path';

export interface LessonCacheEntry {
  text: string;
  provider: string;
  model: string;
  createdAt: number;
  lastHitAt: number;
  hits: number;
}

interface CacheFileShape {
  version: '1.0';
  totalHits: number;
  entries: Record<string, LessonCacheEntry>;
}

const DEFAULT_CACHE_PATH = process.env.LESSON_CACHE_PATH
  ? path.resolve(process.env.LESSON_CACHE_PATH)
  : process.env.VERCEL
    ? path.join('/tmp', 'lesson-cache.json')
    : path.resolve(process.cwd(), 'data', 'lesson-cache.json');

const MAX_ENTRIES = 300;
const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days for shared school chapters

let loaded = false;
let cachePath = DEFAULT_CACHE_PATH;
let totalHits = 0;
const memoryCache = new Map<string, LessonCacheEntry>();

function ensureLoaded(): void {
  if (loaded) return;
  loaded = true;
  try {
    if (!fs.existsSync(cachePath)) return;
    const raw = fs.readFileSync(cachePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<CacheFileShape>;
    if (typeof parsed.totalHits === 'number' && Number.isFinite(parsed.totalHits)) {
      totalHits = parsed.totalHits;
    }
    if (parsed.entries && typeof parsed.entries === 'object') {
      const now = Date.now();
      for (const [k, v] of Object.entries(parsed.entries)) {
        if (v && typeof v.text === 'string' && v.text && now - (v.createdAt || 0) < TTL_MS) {
          memoryCache.set(k, v);
        }
      }
    }
  } catch {
    // Non-fatal: start with empty cache if file is missing/corrupt
  }
}

function flushToDisk(): void {
  try {
    const dir = path.dirname(cachePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const entries: Record<string, LessonCacheEntry> = {};
    for (const [k, v] of memoryCache.entries()) {
      entries[k] = v;
    }
    const payload: CacheFileShape = { version: '1.0', totalHits, entries };
    const tmp = `${cachePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload), 'utf-8');
    fs.renameSync(tmp, cachePath);
  } catch {
    // Ignore read-only or disk-quota errors — L1 memory cache still works
  }
}

export function setLessonCachePathForTesting(customPath: string | null): void {
  cachePath = customPath || DEFAULT_CACHE_PATH;
  loaded = false;
  totalHits = 0;
  memoryCache.clear();
}

export function getSharedCachedLesson(key: string): string | null {
  ensureLoaded();
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt >= TTL_MS) {
    memoryCache.delete(key);
    return null;
  }
  entry.hits = (entry.hits || 0) + 1;
  entry.lastHitAt = Date.now();
  totalHits += 1;
  // Refresh LRU order
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  // Persist hit counters periodically (every 5 hits) to avoid extra disk I/O
  if (totalHits % 5 === 0) flushToDisk();
  return entry.text;
}

export function setSharedCachedLesson(
  key: string,
  text: string,
  meta: { provider: string; model: string },
): void {
  if (!key || !text) return;
  ensureLoaded();
  if (memoryCache.size >= MAX_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  const now = Date.now();
  memoryCache.set(key, {
    text,
    provider: meta.provider,
    model: meta.model,
    createdAt: now,
    lastHitAt: now,
    hits: 0,
  });
  flushToDisk();
}

export function getLessonCacheStats() {
  ensureLoaded();
  return {
    entries: memoryCache.size,
    maxEntries: MAX_ENTRIES,
    totalHits,
    ttlDays: Math.round(TTL_MS / (24 * 60 * 60 * 1000)),
    persistence: process.env.VERCEL ? 'ephemeral-tmp' : 'local-disk',
  };
}
