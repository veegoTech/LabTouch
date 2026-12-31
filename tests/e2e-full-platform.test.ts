/**
 * LabTouch — Prompt 12 Full 15-Topic Integration, Security & Regression QA Suite
 * Run with: npm run test:e2e
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { generateLocalSimulator } from '../js/local-simulators.js';

const FIFTEEN_TOPICS = [
  { topic: 'Photosynthesis', subject: 'Biology' },
  { topic: "Newton's Laws", subject: 'Physics' },
  { topic: 'Quadratic Equations', subject: 'Mathematics' },
  { topic: 'World War II', subject: 'History' },
  { topic: 'Water Cycle', subject: 'Geography' },
  { topic: 'Demand and Supply', subject: 'Economics' },
  { topic: 'Python Loops', subject: 'Programming' },
  { topic: 'English Tenses', subject: 'Language' },
  { topic: 'Crop Cultivation', subject: 'Agriculture' },
  { topic: 'Database Normalisation', subject: 'Computer Science' },
  { topic: 'Chemical Bonding', subject: 'Chemistry' },
  { topic: 'Indian Constitution', subject: 'Civics' },
  { topic: 'Business Accounting', subject: 'Commerce' },
  { topic: 'Soil Fertility', subject: 'Agriculture' },
  { topic: 'Artificial Intelligence Fundamentals', subject: 'Technology' },
];

async function run() {
  // 1. Verify existing local simulator templates preserved (EN & TA)
  const localEn = generateLocalSimulator({ topicText: 'Ohm law circuit voltage resistance', gradeLevel: 'Class 9–10', outputLanguage: 'English' });
  const localTa = generateLocalSimulator({ topicText: 'photosynthesis plant light', gradeLevel: 'Class 9–10', outputLanguage: 'Tamil' });
  assert.ok(localEn && localEn.simulatorHtml.length > 200, 'Local EN simulator preserved');
  assert.ok(localTa && localTa.simulatorHtml.length > 200, 'Local TA simulator preserved');
  console.log('PASS  Existing local offline simulator templates (EN & TA) preserved');

  // 2. Verify zero eval() / new Function() in runtime JS/TS modules
  const scanDirs = ['js/simulation', 'js/activity', 'js/video', 'js/assessment', 'js/workspace', 'server/simulation', 'server/activity', 'server/video', 'server/assessment'];
  for (const dir of scanDirs) {
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.js') && !file.endsWith('.ts')) continue;
      const content = fs.readFileSync(`${dir}/${file}`, 'utf-8');
      const stripped = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      assert.ok(!/\beval\s*\(/.test(stripped), `Forbidden eval() in ${dir}/${file}`);
      assert.ok(!/new\s+Function\s*\(/.test(stripped), `Forbidden new Function() in ${dir}/${file}`);
    }
  }
  console.log('PASS  Security scan: ZERO eval() / new Function() in all new runtime modules');

  // 3. Spawn isolated production server and test ALL 15 topics end-to-end
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'labtouch-e2e-'));
  const port = 4341;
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
        VIDEO_PROVIDER: '',
        VIDEO_PROVIDER_API_KEY: '',
        LEARNING_STORE_PATH: path.join(tmpDir, 'e2e-store.json'),
        RATE_LIMIT_MAX: '500', // high limit solely for 15-topic E2E sweep
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const base = `http://127.0.0.1:${port}`;
  try {
    let health: { endpoints: string[]; status: string; aiEnabled: boolean } | null = null;
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`${base}/api/health`);
        if (r.ok) {
          const text = await r.text();
          // Ensure NO secret env values leaked in health payload
          assert.ok(!text.includes('API_KEY') && !text.includes('gsk_') && !text.includes('AIza'));
          health = JSON.parse(text);
          break;
        }
      } catch { /* retry */ }
      await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(health && health.status === 'ok', 'Production server failed to boot');
    assert.ok(health.endpoints.length >= 21, `Expected >=21 endpoints, got ${health.endpoints.length}`);
    console.log(`PASS  /api/health healthy with ${health.endpoints.length} mounted endpoints (zero leaked secrets)`);

    const post = async (ep: string, body: Record<string, unknown>, studentId = 'e2e_alice') => {
      const r = await fetch(`${base}${ep}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-student-id': studentId },
        body: JSON.stringify(body),
      });
      return { status: r.status, json: await r.json().catch(() => ({})) };
    };

    // Run full 15-topic pipeline sweep (EN + TA sample)
    const startMs = Date.now();
    for (let idx = 0; idx < FIFTEEN_TOPICS.length; idx++) {
      const { topic } = FIFTEEN_TOPICS[idx];
      const lang = idx % 3 === 0 ? 'Tamil' : 'English';
      const sid = `e2e_topic_${idx}`;

      const c = await post('/api/concept/analyze', { inputText: topic, outputLanguage: lang, allowOfflineFallback: true }, sid);
      assert.equal(c.status, 200, `${topic}: concept failed`);

      const t = await post('/api/teaching/select', { topicText: topic, concept: c.json, outputLanguage: lang, allowOfflineFallback: true }, sid);
      assert.equal(t.status, 200, `${topic}: teaching failed`);

      const e = await post('/api/explanation/generate', { topicText: topic, concept: c.json, teachingPlan: t.json, outputLanguage: lang, allowOfflineFallback: true }, sid);
      assert.equal(e.status, 200, `${topic}: explanation failed`);

      const v = await post('/api/visual/generate', { topicText: topic, concept: c.json, explanation: e.json, outputLanguage: lang, allowOfflineFallback: true }, sid);
      assert.equal(v.status, 200, `${topic}: visual failed`);

      const sq = await post('/api/learning/sequence', { topicText: topic, concept: c.json, explanation: e.json, outputLanguage: lang, allowOfflineFallback: true }, sid);
      assert.equal(sq.status, 200, `${topic}: sequence failed`);

      const sim = await post('/api/simulation/generate', { topicText: topic, concept: c.json, explanation: e.json, outputLanguage: lang, allowOfflineFallback: true }, sid);
      assert.equal(sim.status, 200, `${topic}: simulation failed`);

      const act = await post('/api/activity/generate', { topicText: topic, concept: c.json, explanation: e.json, outputLanguage: lang, allowOfflineFallback: true }, sid);
      assert.equal(act.status, 200, `${topic}: activity failed`);

      const vid = await post('/api/video/plan', { topicText: topic, concept: c.json, explanation: e.json, outputLanguage: lang, allowOfflineFallback: true }, sid);
      assert.equal(vid.status, 200, `${topic}: video failed`);

      const asmt = await post('/api/assessment/generate', { topicText: topic, concept: c.json, explanation: e.json, outputLanguage: lang, allowOfflineFallback: true }, sid);
      assert.equal(asmt.status, 200, `${topic}: assessment failed`);

      const sub = await post('/api/assessment/submit', { assessment: asmt.json, answers: { Q1: true, Q2: `${topic} helps understand real examples because it connects ideas.` }, timeTakenSeconds: 40 }, sid);
      assert.equal(sub.status, 200, `${topic}: submit failed`);

      const rec = await (await fetch(`${base}/api/learning/recommendations?studentId=${sid}`)).json() as { recommendations: unknown[] };
      assert.ok(rec.recommendations.length > 0, `${topic}: recommendations empty`);
      console.log(`PASS  [${idx + 1}/15] ${topic} (${lang}) — full 11-step pipeline OK`);
    }
    const elapsedMs = Date.now() - startMs;
    console.log(`PASS  All 15 topics completed in ${elapsedMs}ms (${Math.round(elapsedMs / 15)}ms/topic avg, offline deterministic mode)`);

    // 4. Security & error-handling probes
    const big = await post('/api/concept/analyze', { inputText: 'x'.repeat(25_000), allowOfflineFallback: true });
    assert.equal(big.status, 400, 'Oversized input rejected with 400');

    const badMime = await post('/api/concept/analyze', {
      file: { name: 'evil.exe', mimeType: 'application/x-msdownload', dataBase64: Buffer.from('MZ').toString('base64') },
      allowOfflineFallback: true,
    });
    assert.equal(badMime.status, 400, 'Disallowed file MIME rejected with 400');

    const badSimFormula = await post('/api/simulation/validate', {
      simulation_necessary: true, topic: 'Probe',
      simulation: {
        id: 'x', simulation_type: 'general', title: 'x', description: 'x',
        variables: [{ id: 'a', label: 'a', control: 'slider', unit: '', default: 1, min: 0, max: 5, step: 1 }],
        outputs: [{ id: 'b', label: 'b', unit: '', formula: 'eval(a)' }],
        visualization: { type: 'general' },
      },
    });
    assert.equal(badSimFormula.status, 400, 'Unsafe formula rejected with 400');

    // Cross-student isolation check
    const bobHist = await (await fetch(`${base}/api/assessment/history?studentId=brand_new_bob`)).json() as { history: unknown[] };
    assert.equal(bobHist.history.length, 0, 'Cross-student isolation preserved');
    console.log('PASS  Security probes (oversized text, bad MIME, eval() formula, student isolation)');

    // Static assets & HTML served in production mode
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.ok(homeHtml.includes('LabTouch') && !homeHtml.includes('Projector Mode'), 'UI clean & Projector Mode removed');
    console.log('PASS  Production static HTML served (Projector Mode absent, LabTouch intact)');
  } finally {
    child.kill();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('E2E FAIL:', err);
  process.exit(1);
});
