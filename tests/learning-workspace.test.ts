/**
 * LabTouch — Universal Student Learning Interface Test Suite
 * Run with: npm run test:workspace
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  buildDynamicSections,
  computeSectionStatus,
  loadStudentSessions,
  saveStudentSession,
} from '../js/workspace/planner.js';

interface TestCase { name: string; run: () => Promise<void> | void; }
const cases: TestCase[] = [];
const t = (name: string, run: () => Promise<void> | void) => cases.push({ name, run });

function makeMemoryStorage(): any {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
  };
}

const TEN_PLANS = [
  {
    topic: 'Photosynthesis',
    methods: ['text_explanation', 'diagram', 'animation', 'video_explanation', 'interactive_activity'],
    seq: ['introduction', 'diagram', 'animation', 'video', 'activity', 'assessment'],
    mustInclude: ['explanation', 'visual', 'sequence', 'video', 'activity', 'assessment'],
    mustExclude: ['simulation'],
  },
  {
    topic: "Newton's Laws",
    methods: ['text_explanation', 'diagram', 'interactive_simulation', 'step_by_step'],
    seq: ['introduction', 'diagram', 'step_by_step', 'simulation', 'assessment'],
    mustInclude: ['explanation', 'visual', 'sequence', 'simulation', 'assessment'],
    mustExclude: ['video'],
  },
  {
    topic: 'Quadratic Equations',
    methods: ['step_by_step', 'graphs_charts', 'interactive_simulation', 'interactive_activity'],
    seq: ['explanation', 'step_by_step', 'graph', 'simulation', 'practice', 'assessment'],
    mustInclude: ['explanation', 'sequence', 'visual', 'simulation', 'activity', 'assessment'],
    mustExclude: ['video'],
  },
  {
    topic: 'World War II',
    methods: ['text_explanation', 'timeline', 'map', 'video_explanation'],
    seq: ['explanation', 'timeline', 'map', 'video', 'assessment'],
    mustInclude: ['explanation', 'visual', 'video', 'assessment'],
    mustExclude: ['simulation', 'sequence'],
  },
  {
    topic: 'Water Cycle',
    methods: ['diagram', 'animation', 'video_explanation'],
    seq: ['explanation', 'diagram', 'animation', 'video', 'assessment'],
    mustInclude: ['explanation', 'visual', 'sequence', 'video', 'assessment'],
    mustExclude: ['simulation'],
  },
  {
    topic: 'Demand and Supply',
    methods: ['graphs_charts', 'interactive_simulation', 'real_world_examples'],
    seq: ['explanation', 'graph', 'simulation', 'assessment'],
    mustInclude: ['explanation', 'visual', 'simulation', 'assessment'],
    mustExclude: ['video'],
  },
  {
    topic: 'Python Loops',
    methods: ['text_explanation', 'step_by_step', 'interactive_simulation', 'interactive_activity'],
    seq: ['explanation', 'step_by_step', 'simulation', 'activity', 'assessment'],
    mustInclude: ['explanation', 'sequence', 'simulation', 'activity', 'assessment'],
    mustExclude: ['video'],
  },
  {
    topic: 'English Tenses',
    methods: ['text_explanation', 'comparison', 'interactive_activity'],
    seq: ['explanation', 'comparison', 'activity', 'assessment'],
    mustInclude: ['explanation', 'visual', 'activity', 'assessment'],
    mustExclude: ['simulation', 'sequence'],
  },
  {
    topic: 'Crop Cultivation',
    methods: ['diagram', 'step_by_step', 'interactive_simulation', 'video_explanation'],
    seq: ['explanation', 'diagram', 'step_by_step', 'simulation', 'video', 'assessment'],
    mustInclude: ['explanation', 'visual', 'sequence', 'simulation', 'video', 'assessment'],
    mustExclude: [],
  },
  {
    topic: 'Database Normalisation',
    methods: ['text_explanation', 'diagram', 'step_by_step', 'interactive_activity'],
    seq: ['explanation', 'diagram', 'step_by_step', 'activity', 'assessment'],
    mustInclude: ['explanation', 'visual', 'sequence', 'activity', 'assessment'],
    mustExclude: ['simulation'],
  },
];

for (let i = 0; i < TEN_PLANS.length; i++) {
  const p = TEN_PLANS[i];
  t(`${i + 1}. ${p.topic} dynamic section visibility & recommended order`, () => {
    const secs = buildDynamicSections({
      teaching_plan: {
        primary_methods: p.methods.map((m) => ({ method: m })),
        secondary_methods: [],
      },
      learning_sequence: p.seq,
    });
    for (const req of p.mustInclude) {
      assert.ok(secs.includes(req), `${p.topic}: expected section "${req}" in [${secs.join(', ')}]`);
    }
    for (const exc of p.mustExclude) {
      assert.ok(!secs.includes(exc), `${p.topic}: should NOT force irrelevant section "${exc}"`);
    }
    // Always ends with assessment when assessment is last in sequence
    assert.equal(secs[secs.length - 1], 'assessment');
  });
}

// 11. Honest status transitions (never mastered by just opening!)
t('11. Status progression never marks viewed/completed as mastered', () => {
  assert.equal(computeSectionStatus({}), 'pending');
  assert.equal(computeSectionStatus({ viewed: true }), 'viewed');
  assert.equal(computeSectionStatus({ viewed: true, attempted: true }), 'attempted');
  assert.equal(computeSectionStatus({ viewed: true, completed: true }), 'completed');
  assert.equal(computeSectionStatus({ viewed: true, completed: true, mastered: true }), 'mastered');
});

// 12. Strict student session isolation & resume persistence
t('12. Session persistence isolates Student A from Student B', () => {
  const store = makeMemoryStorage();
  saveStudentSession('alice_ws', {
    sessionId: 'ws_1',
    topic: 'Photosynthesis',
    subject: 'Biology',
    studentLevel: 'beginner',
    outputLanguage: 'Tamil',
    sections: ['explanation', 'visual', 'assessment'],
    viewedSections: ['explanation'],
    completedSections: ['explanation'],
    activeSection: 'visual',
  }, store);

  const aliceList = loadStudentSessions('alice_ws', store);
  const bobList = loadStudentSessions('bob_ws', store);
  assert.equal(aliceList.length, 1);
  assert.equal(aliceList[0].outputLanguage, 'Tamil');
  assert.equal(aliceList[0].activeSection, 'visual');
  assert.equal(bobList.length, 0);
});

// 13. Full end-to-end HTTP unified pipeline smoke test (all 9 engines wired!)
t('13. End-to-end unified HTTP pipeline across all 9 engines', async () => {
  const port = 4333;
  const child = spawn(
    process.execPath,
    ['node_modules/tsx/dist/cli.mjs', 'server.ts', '--prod'],
    {
      env: {
        ...process.env,
        PORT: String(port),
        AI_PROVIDER: 'auto',
        GEMINI_API_KEY: '',
        GROQ_API_KEY: '',
        OPENROUTER_API_KEY: '',
        OLLAMA_ENABLED: 'false',
        OLLAMA_MODEL: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const base = `http://127.0.0.1:${port}`;
  try {
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`${base}/api/health`);
        if (r.ok) { ready = true; break; }
      } catch { /* retry */ }
      await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(ready, 'Server failed to start');

    const post = async (ep: string, body: Record<string, unknown>) => {
      const r = await fetch(`${base}${ep}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-student-id': 'ws_e2e_stu' },
        body: JSON.stringify(body),
      });
      assert.equal(r.status, 200, `${ep} failed with ${r.status}`);
      return r.json();
    };

    const topicText = 'Photosynthesis';
    const concept = await post('/api/concept/analyze', { inputText: topicText, allowOfflineFallback: true });
    const teachingPlan = await post('/api/teaching/select', { topicText, concept, allowOfflineFallback: true });
    const explanation = await post('/api/explanation/generate', { topicText, concept, teachingPlan, allowOfflineFallback: true });
    const visual = await post('/api/visual/generate', { topicText, concept, explanation, allowOfflineFallback: true });
    const sequence = await post('/api/learning/sequence', { topicText, concept, explanation, allowOfflineFallback: true });
    const simulation = await post('/api/simulation/generate', { topicText, concept, explanation, allowOfflineFallback: true });
    const activity = await post('/api/activity/generate', { topicText, concept, explanation, allowOfflineFallback: true });
    const video = await post('/api/video/plan', { topicText, concept, explanation, allowOfflineFallback: true });
    const assessment = await post('/api/assessment/generate', { topicText, concept, explanation, allowOfflineFallback: true });

    assert.ok(concept && teachingPlan && explanation && visual && sequence && simulation && activity && video && assessment);

    // Check progress & recommendations return cleanly
    assert.equal((await fetch(`${base}/api/learning/progress?studentId=ws_e2e_stu`)).status, 200);
    assert.equal((await fetch(`${base}/api/learning/recommendations?studentId=ws_e2e_stu`)).status, 200);
    assert.equal((await fetch(`${base}/`)).status, 200);
  } finally {
    child.kill();
  }
});

async function main() {
  let passed = 0;
  for (const tc of cases) {
    await tc.run();
    console.log(`PASS  ${tc.name}`);
    passed++;
  }
  console.log(`\nUnified Workspace Tests: ${passed}/${cases.length} passed.`);
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
