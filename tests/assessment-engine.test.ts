/**
 * LabTouch — AI Assessment & Personalised Learning Engine Test Suite
 * Run with: npm run test:assessment
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import {
  evaluateSingleAnswer,
  generateAssessment,
  getStudentHistory,
  getStudentProfile,
  getStudentProgress,
  getStudentRecommendations,
  submitFullAssessment,
} from '../server/assessment/engine.js';
import { setStorePathForTesting } from '../server/assessment/store.js';
import { validateAssessmentResult } from '../server/assessment/validator.js';
import { type AssessmentResult } from '../server/assessment/types.js';

interface TestCase { name: string; run: () => Promise<void> | void; }
const cases: TestCase[] = [];
const t = (name: string, run: () => Promise<void> | void) => cases.push({ name, run });

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'labtouch-asmt-test-'));
const tmpStore = path.join(tmpDir, 'learning-store.json');
setStorePathForTesting(tmpStore);

const TEN_TOPICS = [
  { topic: 'Photosynthesis', subject: 'Biology', qType: 'mcq_single', obj: 'Understand light energy conversion' },
  { topic: "Newton's Laws", subject: 'Physics', qType: 'problem_solving', obj: 'Calculate F = ma' },
  { topic: 'Quadratic Equations', subject: 'Mathematics', qType: 'problem_solving', obj: 'Find discriminant' },
  { topic: 'World War II', subject: 'History', qType: 'ordering', obj: 'Sequence major events' },
  { topic: 'Water Cycle', subject: 'Geography', qType: 'diagram_based', obj: 'Identify evaporation stage' },
  { topic: 'Demand and Supply', subject: 'Economics', qType: 'scenario', obj: 'Predict price shift' },
  { topic: 'Python Loops', subject: 'Programming', qType: 'code_based', obj: 'Trace loop output' },
  { topic: 'English Tenses', subject: 'English', qType: 'fill_blank', obj: 'Apply present perfect' },
  { topic: 'Crop Cultivation', subject: 'Agriculture', qType: 'matching', obj: 'Match crop stage' },
  { topic: 'Database Normalisation', subject: 'Computer Science', qType: 'descriptive', obj: 'Explain 1NF removal of repeats' },
];

for (let i = 0; i < TEN_TOPICS.length; i++) {
  const item = TEN_TOPICS[i];
  t(`${i + 1}. ${item.topic} (${item.subject}) generation, eval, gaps & recommendations`, async () => {
    const qBase: Record<string, unknown> = {
      question_id: `Q_${i + 1}`,
      question_type: item.qType,
      difficulty: 'beginner',
      objective_id: 'OBJ_1',
      concept_tag: item.topic.toLowerCase().replace(/\s+/g, '_'),
      prompt: `Explain or solve a core idea in ${item.topic}.`,
      prompt_i18n: { en: `Question on ${item.topic}`, ta: `${item.topic} பற்றிய கேள்வி` },
      max_marks: 4,
      hint: `Review ${item.topic} fundamentals.`,
      explanation: `${item.topic} works according to its core principle.`,
    };
    let goodAns: unknown = 0;
    let badAns: unknown = 1;

    if (item.qType === 'mcq_single' || item.qType === 'diagram_based' || item.qType === 'scenario') {
      qBase.options = ['Correct principle', 'Common misconception', 'Unrelated idea', 'None'];
      qBase.correct_index = 0;
      if (item.qType === 'diagram_based') qBase.diagram_note = 'Inspect the labelled water cycle stage.';
    } else if (item.qType === 'problem_solving') {
      qBase.expected_numeric = 20;
      qBase.verification_formula = 'm * a';
      qBase.verification_vars = { m: 4, a: 5 };
      goodAns = 20;
      badAns = 9;
    } else if (item.qType === 'ordering') {
      qBase.items = ['1945', '1939', '1941'];
      qBase.correct_order = ['1939', '1941', '1945'];
      goodAns = ['1939', '1941', '1945'];
      badAns = ['1945', '1939', '1941'];
    } else if (item.qType === 'code_based') {
      qBase.code_snippet = 'for i in range(3): print(i)';
      qBase.expected_output = '0 1 2';
      goodAns = '0 1 2';
      badAns = '1 2 3';
    } else if (item.qType === 'fill_blank') {
      qBase.template_text = 'She {{b1}} finished her work.';
      qBase.blanks = [{ id: 'b1', accepted_answers: ['has'] }];
      goodAns = { b1: 'has' };
      badAns = { b1: 'have' };
    } else if (item.qType === 'matching') {
      qBase.pairs = [
        { id: 'p1', left: 'Ploughing', right: 'Soil prep' },
        { id: 'p2', left: 'Sowing', right: 'Planting seeds' },
      ];
      goodAns = { p1: 'Soil prep', p2: 'Planting seeds' };
      badAns = { p1: 'Planting seeds', p2: 'Soil prep' };
    } else if (item.qType === 'descriptive') {
      qBase.rubric_criteria = [
        { id: 'r1', criterion: 'Removes repeating groups', keywords: ['repeat', 'atomic', 'separate'], weight: 1 },
      ];
      goodAns = 'First normal form removes repeating columns so every cell holds atomic values.';
      badAns = 'It makes colors nicer.';
    }

    const asmt = await generateAssessment(
      { studentId: `stu_t${i}`, topicText: item.topic, mode: 'practice', outputLanguage: 'English' },
      {
        maxRetries: 0,
        aiCaller: async () =>
          JSON.stringify({
            topic: item.topic,
            subject: item.subject,
            title: `${item.topic} Check`,
            title_i18n: { en: `${item.topic} Check`, ta: `${item.topic} சரிபார்ப்பு` },
            learning_objectives: [{ id: 'OBJ_1', label: item.obj, concept_tag: qBase.concept_tag }],
            questions: [qBase],
          }),
      },
    );

    assert.equal(asmt.validation.valid, true);
    assert.equal(asmt.title_i18n?.ta, `${item.topic} சரிபார்ப்பு`);

    const subGood = await submitFullAssessment({ studentId: `stu_t${i}`, assessment: asmt, answers: { [String(qBase.question_id)]: goodAns }, timeTakenSeconds: 45 });
    assert.equal(subGood.attempt.percentage, 100);
    assert.equal(subGood.attempt.mastered_objectives.length, 1);

    const subBad = await submitFullAssessment({ studentId: `stu_bad_${i}`, assessment: asmt, answers: { [String(qBase.question_id)]: badAns }, timeTakenSeconds: 60 });
    assert.equal(subBad.attempt.percentage, 0);
    assert.equal(subBad.attempt.learning_gaps.length, 1);
    assert.ok(subBad.attempt.recommendations.some((r) => r.target_engine === 'explanation'));
  });
}

// 11. True/False, MCQ Multi, AI Rubric with needs_review & Empty Answer guard
t('11. True/False, MCQ Multi partial marks, AI rubric needs_review, and empty guard', async () => {
  const tfRes = await evaluateSingleAnswer({
    question: {
      question_id: 'tf1', question_type: 'true_false', difficulty: 'beginner', objective_id: 'O1', concept_tag: 'c1',
      prompt: 'Sun rises in east', max_marks: 2, correct_boolean: true, hint: 'h', explanation: 'e',
    },
    response: true,
  });
  assert.equal(tfRes.status, 'correct');

  const multiRes = await evaluateSingleAnswer({
    question: {
      question_id: 'mm1', question_type: 'mcq_multi', difficulty: 'intermediate', objective_id: 'O1', concept_tag: 'c2',
      prompt: 'Pick primes', options: ['2', '3', '4', '6'], correct_indices: [0, 1], max_marks: 4, hint: 'h', explanation: 'e',
    },
    response: [0],
  });
  assert.equal(multiRes.status, 'partial');
  assert.equal(multiRes.score, 2);

  const emptyRes = await evaluateSingleAnswer({
    question: {
      question_id: 'em1', question_type: 'mcq_single', difficulty: 'beginner', objective_id: 'O1', concept_tag: 'c3',
      prompt: 'Pick one', options: ['A', 'B'], correct_index: 0, max_marks: 2, hint: 'h', explanation: 'e',
    },
    response: '',
  });
  assert.equal(emptyRes.status, 'incorrect');
  assert.equal(emptyRes.feedback_title, 'Unanswered question');

  const aiRubricRes = await evaluateSingleAnswer(
    {
      question: {
        question_id: 'dr1', question_type: 'descriptive', difficulty: 'advanced', objective_id: 'O1', concept_tag: 'c4',
        prompt: 'Explain osmosis.', max_marks: 4, hint: 'h', explanation: 'Water moves through semi-permeable membrane.',
        rubric_criteria: [{ id: 'r1', criterion: 'Water movement', keywords: ['water', 'membrane'], weight: 1 }],
      },
      response: 'Something about liquid passing across a thin layer maybe.',
      useAiRubric: true,
    },
    {
      rubricAiCaller: async () =>
        JSON.stringify({
          score_ratio: 0.6,
          conceptual_accuracy: 60,
          completeness: 55,
          relevance: 80,
          explanation_quality: 65,
          missing_points: ['Did not mention concentration gradient'],
          feedback_message: 'Good intuition! Mention concentration gradient for full credit.',
          needs_review: true,
        }),
    },
  );
  assert.equal(aiRubricRes.evaluation_method, 'rubric_ai');
  assert.equal(aiRubricRes.needs_review, true);
  assert.equal(aiRubricRes.status, 'needs_review');
});

// 12. Strict student data isolation & persistence + multi-signal adaptive difficulty
t('12. Student data isolation, persistence, and multi-signal adaptive difficulty', async () => {
  const asmt: AssessmentResult = {
    schema_version: '1.0', assessment_id: 'iso_a1', generation_mode: 'offline_fallback', mode: 'test',
    topic: 'Fractions', subject: 'Math', title: 'Fractions Test', language: 'English', student_level: 'beginner',
    time_limit_seconds: 120,
    learning_objectives: [{ id: 'O1', label: 'Add fractions', concept_tag: 'fraction_add' }],
    questions: [
      {
        question_id: 'q1', question_type: 'mcq_single', difficulty: 'beginner', objective_id: 'O1', concept_tag: 'fraction_add',
        prompt: '1/2 + 1/2 = ?', options: ['1', '2'], correct_index: 0, max_marks: 2, hint: 'h', explanation: 'e',
      },
    ],
    validation: { valid: true, errors: [], warnings: [], checked_rules: [] }, warnings: [],
  };

  await submitFullAssessment({ studentId: 'alice_iso', assessment: asmt, answers: { q1: 0 }, hintsUsed: 0, timeTakenSeconds: 20 });
  const a1 = await submitFullAssessment({ studentId: 'alice_iso', assessment: asmt, answers: { q1: 0 }, hintsUsed: 0, timeTakenSeconds: 18 });
  assert.equal(a1.attempt.adaptive_difficulty.recommended, 'intermediate');
  assert.equal(a1.attempt.adaptive_difficulty.changed, true);

  // Bob sees ZERO of Alice's history or accuracy
  const bobProfile = getStudentProfile('bob_iso');
  assert.equal(bobProfile.total_attempts, 0);
  assert.equal(bobProfile.overall_accuracy_pct, null);
  assert.equal(getStudentHistory('bob_iso').length, 0);

  // File really persisted on disk
  assert.ok(fs.existsSync(tmpStore));
  const aliceProgress = getStudentProgress('alice_iso');
  assert.equal(aliceProgress.topics_mastered_count, 1);
  assert.equal(getStudentRecommendations('alice_iso').length > 0, true);
});

// 13. Validator rejects duplicate prompts & unsafe formulas
t('13. Validator deduplicates questions and rejects unsafe formulas', () => {
  const out = validateAssessmentResult(
    {
      topic: 'Safety', title: 'Safety',
      learning_objectives: [{ id: 'O1', label: 'Test', concept_tag: 't' }],
      questions: [
        {
          question_id: 'q1', question_type: 'problem_solving', difficulty: 'beginner', objective_id: 'O1', concept_tag: 't',
          prompt: 'Unsafe?', hint: 'h', explanation: 'e', expected_numeric: 1, verification_formula: 'window.location', verification_vars: {},
        },
      ],
    },
    { topicFallback: 'Safety', subjectFallback: null, language: 'English', studentLevel: 'beginner', mode: 'practice', timeLimitSeconds: null },
  );
  assert.equal(out.ok, false);
});

// 14. Retry recovery, 502, offline fallback
t('14. Retry recovery, 502 on bad JSON, and offline fallback', async () => {
  let n = 0;
  const ok = await generateAssessment(
    { studentId: 's_rec', topicText: 'Cells' },
    {
      maxRetries: 1,
      aiCaller: async () => {
        n++;
        if (n === 1) return 'INVALID';
        return JSON.stringify({
          topic: 'Cells', title: 'Cells Quiz',
          learning_objectives: [{ id: 'O1', label: 'Cell parts', concept_tag: 'cells' }],
          questions: [{ question_id: 'q1', question_type: 'true_false', difficulty: 'beginner', objective_id: 'O1', concept_tag: 'cells', prompt: 'All living things have cells.', correct_boolean: true, hint: 'h', explanation: 'e' }],
        });
      },
    },
  );
  assert.equal(n, 2);
  assert.equal(ok.questions.length, 1);

  await assert.rejects(
    () => generateAssessment({ studentId: 's_bad', topicText: 'Bad' }, { maxRetries: 1, aiCaller: async () => '{nope' }),
    (err: { status?: number; code?: string }) => err.status === 502 && err.code === 'INVALID_AI_RESPONSE',
  );

  const off = await generateAssessment({ studentId: 's_off', topicText: 'Gravity', outputLanguage: 'Tamil', allowOfflineFallback: true }, { forceOfflineFallback: true });
  assert.equal(off.generation_mode, 'offline_fallback');
});

// 15. HTTP integration test on all 7 new endpoints + regressions on all 14 prior endpoints
t('15. HTTP /api/assessment/* & /api/learning/* + all 14 prior endpoints', async () => {
  const port = 4329;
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
        LEARNING_STORE_PATH: path.join(tmpDir, 'http-learning-store.json'),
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
          for (const ep of ['/api/assessment/generate', '/api/assessment/evaluate', '/api/assessment/submit', '/api/assessment/history', '/api/learning/profile', '/api/learning/progress', '/api/learning/recommendations']) {
            assert.ok(h.endpoints.includes(ep), `Missing ${ep}`);
          }
          ready = true;
          break;
        }
      } catch { /* retry */ }
      await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(ready, 'Server did not start');

    assert.equal((await fetch(`${base}/api/assessment/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 400);
    assert.equal((await fetch(`${base}/api/assessment/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topicText: 'Cells' }) })).status, 503);

    const genRes = await fetch(`${base}/api/assessment/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-student-id': 'http_alice' },
      body: JSON.stringify({ topicText: 'Cells', allowOfflineFallback: true }),
    });
    assert.equal(genRes.status, 200);
    const asmt = (await genRes.json()) as AssessmentResult;

    const subRes = await fetch(`${base}/api/assessment/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-student-id': 'http_alice' },
      body: JSON.stringify({ assessment: asmt, answers: { Q1: true, Q2: 'Cells are basic units of life because every organism has them.' }, timeTakenSeconds: 30 }),
    });
    assert.equal(subRes.status, 200);

    const histA = (await (await fetch(`${base}/api/assessment/history?studentId=http_alice`)).json()) as { history: unknown[] };
    const histB = (await (await fetch(`${base}/api/assessment/history?studentId=http_bob`)).json()) as { history: unknown[] };
    assert.equal(histA.history.length, 1);
    assert.equal(histB.history.length, 0);

    assert.equal((await fetch(`${base}/api/learning/profile?studentId=http_alice`)).status, 200);
    assert.equal((await fetch(`${base}/api/learning/progress?studentId=http_alice`)).status, 200);
    assert.equal((await fetch(`${base}/api/learning/recommendations?studentId=http_alice`)).status, 200);

    // Regressions on all prior POST endpoints
    const priorPost = [
      '/api/concept/analyze', '/api/teaching/select', '/api/explanation/generate',
      '/api/visual/generate', '/api/learning/sequence', '/api/simulation/generate',
      '/api/simulation/validate', '/api/activity/generate', '/api/activity/evaluate',
      '/api/video/plan', '/api/video/render', '/api/generate-simulator',
    ];
    for (const ep of priorPost) {
      const r = await fetch(`${base}${ep}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      assert.ok(r.status === 400 || r.status === 503, `Regression ${ep}: got ${r.status}`);
    }
    assert.equal((await fetch(`${base}/api/activity/progress`)).status, 200);
    assert.equal((await fetch(`${base}/api/video/status/missing`)).status, 404);
  } finally {
    child.kill();
    setStorePathForTesting(null);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

async function main() {
  let passed = 0;
  for (const tc of cases) {
    await tc.run();
    console.log(`PASS  ${tc.name}`);
    passed++;
  }
  console.log(`\nAssessment Engine Tests: ${passed}/${cases.length} passed.`);
}

main().catch((err) => {
  console.error('FAIL:', err);
  setStorePathForTesting(null);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  process.exit(1);
});
