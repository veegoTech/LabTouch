/**
 * LabTouch — Universal Interactive Learning Activity Engine Test Suite
 * Run with: npm run test:activity
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateActivities } from '../server/activity/engine.js';
import {
  evaluateActivitySubmission,
  getActivityProgress,
  resetProgressSession,
} from '../server/activity/evaluator.js';
import { validateActivityResult } from '../server/activity/validator.js';
import { type ActivityItem } from '../server/activity/types.js';

interface TestCase {
  name: string;
  run: () => Promise<void> | void;
}
const cases: TestCase[] = [];
const t = (name: string, run: () => Promise<void> | void) => cases.push({ name, run });

async function makeValidated(activity: Partial<ActivityItem>, topic = 'Test Topic', subject = 'General') {
  const res = await generateActivities(
    { topicText: topic, studentLevel: 'beginner', outputLanguage: 'English' },
    {
      maxRetries: 0,
      aiCaller: async () =>
        JSON.stringify({
          topic,
          subject,
          selection_reason: 'Targeted active practice.',
          activities: [
            {
              activity_id: 'ACT_T',
              difficulty: 'beginner',
              instructions: 'Complete the task.',
              prompt: 'Solve this.',
              hint: 'Check the core rule.',
              explanation: 'Here is why this answer works.',
              ...activity,
            },
          ],
        }),
    },
  );
  return res.activities[0];
}

// 1. Python – Debugging and Loop Challenges (problem_solving + formula verification)
t('1. Python – Debugging and Loop Challenge (correct & incorrect)', async () => {
  const act = await makeValidated(
    {
      activity_type: 'problem_solving',
      title: 'Fix & Trace the For Loop',
      code_snippet: 'total = 0\nfor i in range(1, 5):\n    total += i\nprint(total)',
      prompt: 'What number does this loop print?',
      expected_numeric: 10,
      numeric_tolerance: 0,
      verification_formula: 'n * (n + 1) / 2',
      verification_vars: { n: 4 },
      misconception_note: 'Remember range(1, 5) stops before 5 (so i = 1, 2, 3, 4).',
    },
    'Python For Loop',
    'Programming',
  );
  const sid = 'sess_t1';
  resetProgressSession(sid);
  const ok = evaluateActivitySubmission({ sessionId: sid, activity: act, response: 10 });
  assert.equal(ok.status, 'correct');
  assert.equal(ok.score, act.scoring.points);

  const wrong = evaluateActivitySubmission({ sessionId: sid, activity: act, response: 15, attemptNumber: 2 });
  assert.equal(wrong.status, 'incorrect');
  assert.ok(wrong.hint);
  assert.ok(wrong.feedback_message.includes('range(1, 5)'));
});

// 2. English – Present Perfect Tense (fill_blank with partial credit)
t('2. English – Present Perfect Tense fill_blank (full, partial, wrong)', async () => {
  const act = await makeValidated(
    {
      activity_type: 'fill_blank',
      title: 'Complete Present Perfect',
      template_text: 'She {{b1}} already {{b2}} her homework.',
      blanks: [
        { id: 'b1', accepted_answers: ['has'] },
        { id: 'b2', accepted_answers: ['finished', 'completed'] },
      ],
    },
    'Present Perfect Tense',
    'English',
  );
  const full = evaluateActivitySubmission({ sessionId: 'sess_t2', activity: act, response: { b1: 'Has', b2: 'finished' } });
  assert.equal(full.status, 'correct');

  const partial = evaluateActivitySubmission({ sessionId: 'sess_t2', activity: act, response: { b1: 'has', b2: 'finish' } });
  assert.equal(partial.status, 'partial');
  assert.ok(partial.score > 0 && partial.score < act.scoring.points);

  const wrong = evaluateActivitySubmission({ sessionId: 'sess_t2', activity: act, response: { b1: 'have', b2: 'finish' } });
  assert.equal(wrong.status, 'incorrect');
});

// 3. Biology – Photosynthesis (ordering + Tamil label preservation)
t('3. Biology – Photosynthesis ordering & Tamil i18n', async () => {
  const act = await makeValidated(
    {
      activity_type: 'ordering',
      title: 'Arrange Photosynthesis Stages',
      title_i18n: { en: 'Arrange Photosynthesis Stages', ta: 'ஒளிச்சேர்க்கை நிலைகளை வரிசைப்படுத்து' },
      items: ['Glucose production', 'Water uptake', 'Sunlight absorption', 'Carbon dioxide intake'],
      correct_order: ['Water uptake', 'Sunlight absorption', 'Carbon dioxide intake', 'Glucose production'],
    },
    'Photosynthesis',
    'Biology',
  );
  assert.equal(act.title_i18n?.ta, 'ஒளிச்சேர்க்கை நிலைகளை வரிசைப்படுத்து');
  const ok = evaluateActivitySubmission({
    sessionId: 'sess_t3',
    activity: act,
    response: ['Water uptake', 'Sunlight absorption', 'Carbon dioxide intake', 'Glucose production'],
  });
  assert.equal(ok.status, 'correct');
  const half = evaluateActivitySubmission({
    sessionId: 'sess_t3',
    activity: act,
    response: ['Water uptake', 'Sunlight absorption', 'Glucose production', 'Carbon dioxide intake'],
  });
  assert.equal(half.status, 'partial');
});

// 4. History – Indian Independence Movement (matching)
t('4. History – Indian Independence Movement matching', async () => {
  const act = await makeValidated(
    {
      activity_type: 'matching',
      title: 'Match Key Events & Years',
      pairs: [
        { id: 'p1', left: 'Revolt of 1857', right: '1857' },
        { id: 'p2', left: 'Dandi March', right: '1930' },
        { id: 'p3', left: 'Quit India Movement', right: '1942' },
      ],
    },
    'Indian Independence Movement',
    'History',
  );
  const ok = evaluateActivitySubmission({
    sessionId: 'sess_t4',
    activity: act,
    response: { p1: '1857', p2: '1930', p3: '1942' },
  });
  assert.equal(ok.status, 'correct');
});

// 5. Geography – Water Cycle (diagram_label)
t('5. Geography – Water Cycle diagram_label', async () => {
  const act = await makeValidated(
    {
      activity_type: 'diagram_label',
      title: 'Label the Water Cycle',
      targets: [
        { id: 't1', clue: 'Liquid water turns into vapour', correct_label: 'Evaporation' },
        { id: 't2', clue: 'Vapour cools into clouds', correct_label: 'Condensation' },
        { id: 't3', clue: 'Water falls as rain', correct_label: 'Precipitation' },
      ],
      label_bank: ['Evaporation', 'Condensation', 'Precipitation', 'Runoff'],
    },
    'Water Cycle',
    'Geography',
  );
  const ok = evaluateActivitySubmission({
    sessionId: 'sess_t5',
    activity: act,
    response: { t1: 'Evaporation', t2: 'Condensation', t3: 'Precipitation' },
  });
  assert.equal(ok.status, 'correct');
});

// 6. Economics – Supply & Demand (simulation_challenge with deterministic formula)
t('6. Economics – Supply & Demand simulation_challenge', async () => {
  const act = await makeValidated(
    {
      activity_type: 'simulation_challenge',
      title: 'Reach Target Equilibrium Quantity',
      prompt: 'Adjust shifts so equilibrium quantity equals 60 units.',
      sim_challenge: {
        target_output_id: 'eq_q',
        target_label: 'Equilibrium Qty',
        target_value: 60,
        tolerance: 1,
        unit: 'units',
        formula: '(100 + d_shift + s_shift) / 2',
        mini_variables: [
          { id: 'd_shift', label: 'Demand Shift', unit: '', min: -20, max: 30, step: 2, default: 0 },
          { id: 's_shift', label: 'Supply Shift', unit: '', min: -20, max: 30, step: 2, default: 0 },
        ],
      },
    },
    'Supply and Demand',
    'Economics',
  );
  const ok = evaluateActivitySubmission({
    sessionId: 'sess_t6',
    activity: act,
    response: { d_shift: 10, s_shift: 10 },
  });
  assert.equal(ok.status, 'correct');
  const miss = evaluateActivitySubmission({
    sessionId: 'sess_t6',
    activity: act,
    response: { d_shift: 0, s_shift: 0 },
  });
  assert.equal(miss.status, 'incorrect');
});

// 7. Agriculture – Seed Germination (drag_drop_classify)
t('7. Agriculture – Seed Germination classify', async () => {
  const act = await makeValidated(
    {
      activity_type: 'drag_drop_classify',
      title: 'Essential vs Not Essential for Germination',
      categories: ['Essential', 'Not Essential'],
      cards: [
        { id: 'c1', label: 'Water', correct_category: 'Essential' },
        { id: 'c2', label: 'Oxygen', correct_category: 'Essential' },
        { id: 'c3', label: 'Direct sunlight (most seeds)', correct_category: 'Not Essential' },
      ],
    },
    'Seed Germination',
    'Agriculture',
  );
  const ok = evaluateActivitySubmission({
    sessionId: 'sess_t7',
    activity: act,
    response: { c1: 'Essential', c2: 'Essential', c3: 'Not Essential' },
  });
  assert.equal(ok.status, 'correct');
});

// 8. Physics – Newton's Laws (mcq_multi)
t('8. Physics – Newton’s Laws mcq_multi', async () => {
  const act = await makeValidated(
    {
      activity_type: 'mcq_multi',
      title: 'Identify True Statements About F = ma',
      options: [
        'Greater force gives greater acceleration (same mass)',
        'Greater mass gives greater acceleration (same force)',
        'Force is measured in Newtons (N)',
        'Unit of mass is m/s',
      ],
      correct_indices: [0, 2],
    },
    "Newton's Laws",
    'Physics',
  );
  const ok = evaluateActivitySubmission({ sessionId: 'sess_t8', activity: act, response: [0, 2] });
  assert.equal(ok.status, 'correct');
  const part = evaluateActivitySubmission({ sessionId: 'sess_t8', activity: act, response: [0] });
  assert.equal(part.status, 'partial');
});

// 9. Mathematics – Quadratic Equations (mcq_single + formula-overridden problem check)
t('9. Mathematics – Quadratic Equations puzzle & answer-key integrity', async () => {
  const act = await makeValidated(
    {
      activity_type: 'puzzle',
      title: 'Find the Discriminant',
      prompt: 'For x² − 4x + 3 = 0, what is b² − 4ac?',
      options: ['0', '4', '16', '-8'],
      correct_index: 1,
    },
    'Quadratic Equations',
    'Mathematics',
  );
  assert.equal(evaluateActivitySubmission({ sessionId: 'sess_t9', activity: act, response: 1 }).status, 'correct');
  assert.equal(evaluateActivitySubmission({ sessionId: 'sess_t9', activity: act, response: 0 }).status, 'incorrect');
});

// 10. Computer Science – Database Normalisation (scenario with multiple valid choices)
t('10. Computer Science – Database Normalisation fair multi-valid scenario', async () => {
  const act = await makeValidated(
    {
      activity_type: 'scenario',
      title: 'Fixing Repeated Columns',
      prompt: 'A student table stores Subject1, Subject2, Subject3 in one row. Best next step?',
      options: [
        'Create a separate Enrollments table linked by StudentID (1NF/2NF)',
        'Add Subject4 and Subject5 columns',
        'Normalize repeating groups into rows with a composite key',
        'Delete student names',
      ],
      valid_option_indices: [0, 2],
    },
    'Database Normalisation',
    'Computer Science',
  );
  assert.equal(evaluateActivitySubmission({ sessionId: 'sess_t10', activity: act, response: 0 }).status, 'correct');
  assert.equal(evaluateActivitySubmission({ sessionId: 'sess_t10', activity: act, response: 2 }).status, 'correct');
  assert.equal(evaluateActivitySubmission({ sessionId: 'sess_t10', activity: act, response: 1 }).status, 'incorrect');
});

// 11. Adaptive Difficulty — NEVER drops on 1 wrong answer; adapts smoothly over rolling window
t('11. Adaptive difficulty progression & milestones', async () => {
  const act = await makeValidated(
    {
      activity_type: 'mcq_single',
      title: 'Quick Check',
      options: ['A', 'B'],
      correct_index: 0,
    },
    'Adaptive Topic',
    'General',
  );
  const sid = 'sess_adapt';
  resetProgressSession(sid);

  // 1 wrong answer does NOT change difficulty
  const r1 = evaluateActivitySubmission({ sessionId: sid, activity: act, response: 1, currentDifficulty: 'intermediate' });
  assert.equal(r1.difficulty_update.changed, false);
  assert.equal(r1.difficulty_update.recommended, 'intermediate');

  // Step down after multiple consecutive wrong answers
  evaluateActivitySubmission({ sessionId: sid, activity: act, response: 1 });
  const r3 = evaluateActivitySubmission({ sessionId: sid, activity: act, response: 1 });
  assert.equal(r3.difficulty_update.recommended, 'beginner');
  assert.equal(r3.difficulty_update.changed, true);

  // Step up after sustained strong accuracy
  const sidUp = 'sess_adapt_up';
  resetProgressSession(sidUp);
  evaluateActivitySubmission({ sessionId: sidUp, activity: act, response: 0, currentDifficulty: 'beginner' });
  evaluateActivitySubmission({ sessionId: sidUp, activity: act, response: 0 });
  const up3 = evaluateActivitySubmission({ sessionId: sidUp, activity: act, response: 0 });
  assert.equal(up3.difficulty_update.recommended, 'intermediate');
  assert.equal(up3.progress.current_streak, 3);
  assert.ok(up3.progress.milestones.includes('Hot Streak (3 in a row)'));
});

// 12. Security & Validator rejects bad permutations & unsafe verification formulas
t('12. Validator rejects bad ordering permutations & unsafe formulas', () => {
  const badOrder = validateActivityResult(
    {
      topic: 'Bad Order',
      activities: [
        {
          activity_id: 'o1',
          activity_type: 'ordering',
          title: 'Bad',
          difficulty: 'beginner',
          instructions: 'Order',
          prompt: 'Order',
          hint: 'h',
          explanation: 'e',
          items: ['A', 'B'],
          correct_order: ['A', 'C'],
        },
      ],
    },
    { topicFallback: 'Bad', subjectFallback: null, language: 'English', studentLevel: 'beginner' },
  );
  assert.equal(badOrder.ok, false);

  const badFormula = validateActivityResult(
    {
      topic: 'Bad Formula',
      activities: [
        {
          activity_id: 'f1',
          activity_type: 'problem_solving',
          title: 'Evil',
          difficulty: 'beginner',
          instructions: 'Solve',
          prompt: 'Solve',
          hint: 'h',
          explanation: 'e',
          expected_numeric: 1,
          verification_formula: 'window.alert(1)',
          verification_vars: {},
        },
      ],
    },
    { topicFallback: 'Bad', subjectFallback: null, language: 'English', studentLevel: 'beginner' },
  );
  assert.equal(badFormula.ok, false);
});

// 13. Offline fallback & retry recovery / 502
t('13. Retry recovery, 502 on bad JSON, and honest offline fallback', async () => {
  let calls = 0;
  const recovered = await generateActivities(
    { topicText: 'Fractions' },
    {
      maxRetries: 1,
      aiCaller: async () => {
        calls++;
        if (calls === 1) return 'NOT_JSON';
        return JSON.stringify({
          topic: 'Fractions',
          selection_reason: 'Check basics',
          activities: [
            {
              activity_id: 'a1',
              activity_type: 'mcq_single',
              title: 'Half',
              difficulty: 'beginner',
              instructions: 'Pick one',
              prompt: '1/2 = ?',
              hint: 'Divide 1 by 2',
              explanation: '0.5',
              options: ['0.25', '0.5'],
              correct_index: 1,
            },
          ],
        });
      },
    },
  );
  assert.equal(calls, 2);
  assert.equal(recovered.activities.length, 1);

  await assert.rejects(
    () => generateActivities({ topicText: 'Broken' }, { maxRetries: 1, aiCaller: async () => '{bad' }),
    (err: { status?: number; code?: string }) => err.status === 502 && err.code === 'INVALID_AI_RESPONSE',
  );

  const off = await generateActivities({ topicText: 'Light', outputLanguage: 'Tamil', allowOfflineFallback: true }, { forceOfflineFallback: true });
  assert.equal(off.generation_mode, 'offline_fallback');
  assert.ok(off.activities.length >= 2);
});

// 14. HTTP API integration tests + regressions on all 8 prior endpoints
t('14. HTTP /api/activity/{generate,evaluate,progress} & all prior endpoints', async () => {
  const port = 4321;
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
        if (r.ok) {
          const h = (await r.json()) as { endpoints: string[] };
          assert.ok(h.endpoints.includes('/api/activity/generate'));
          assert.ok(h.endpoints.includes('/api/activity/evaluate'));
          assert.ok(h.endpoints.includes('/api/activity/progress'));
          ready = true;
          break;
        }
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(ready, 'Server failed to start');

    // Generate 400 / 503 / 200 offline
    assert.equal((await fetch(`${base}/api/activity/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 400);
    assert.equal((await fetch(`${base}/api/activity/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topicText: 'Cells' }) })).status, 503);

    const offRes = await fetch(`${base}/api/activity/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topicText: 'Cells', allowOfflineFallback: true }),
    });
    assert.equal(offRes.status, 200);
    const offJson = (await offRes.json()) as { activities: ActivityItem[] };
    const firstAct = offJson.activities[0];

    // Evaluate via HTTP
    const evalRes = await fetch(`${base}/api/activity/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 'http_sess', activity: firstAct, response: firstAct.correct_order }),
    });
    assert.equal(evalRes.status, 200);
    const evalJson = (await evalRes.json()) as { status: string; progress: { total_completed: number } };
    assert.equal(evalJson.status, 'correct');
    assert.equal(evalJson.progress.total_completed, 1);

    // Fetch progress via HTTP
    const progRes = await fetch(`${base}/api/activity/progress?sessionId=http_sess`);
    assert.equal(progRes.status, 200);
    const progJson = (await progRes.json()) as { total_completed: number };
    assert.equal(progJson.total_completed, 1);

    // Also verify helper
    assert.equal(getActivityProgress('http_sess').total_completed, 0); // separate process memory check (0 in test runner)

    // Regressions on all 8 prior endpoints
    const prior = [
      '/api/concept/analyze',
      '/api/teaching/select',
      '/api/explanation/generate',
      '/api/visual/generate',
      '/api/learning/sequence',
      '/api/simulation/generate',
      '/api/simulation/validate',
      '/api/generate-simulator',
    ];
    for (const ep of prior) {
      const r = await fetch(`${base}${ep}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.ok(r.status === 400 || r.status === 503, `Regression ${ep}: expected 400/503, got ${r.status}`);
    }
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
  console.log(`\nActivity Engine Tests: ${passed}/${cases.length} passed.`);
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
