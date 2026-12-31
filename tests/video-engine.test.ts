/**
 * LabTouch — AI Video Explanation Engine Test Suite
 * Run with: npm run test:video
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { planVideoLesson, renderVideoLesson, getVideoStatus } from '../server/video/engine.js';
import { getExternalVideoProviderStatus } from '../server/video/provider.js';
import { type VideoPlanResult } from '../server/video/types.js';

interface TestCase {
  name: string;
  run: () => Promise<void> | void;
}
const cases: TestCase[] = [];
const t = (name: string, run: () => Promise<void> | void) => cases.push({ name, run });

const TEN_TOPICS = [
  { topic: 'Photosynthesis', subject: 'Biology', kind: 'process_diagram', formula: '6CO2 + 6H2O -> C6H12O6 + 6O2' },
  { topic: "Newton's Laws", subject: 'Physics', kind: 'diagram', formula: 'F = m * a' },
  { topic: 'Quadratic Equations', subject: 'Mathematics', kind: 'graph_chart', formula: 'x = (-b ± √(b² - 4ac)) / 2a' },
  { topic: 'World War II', subject: 'History', kind: 'timeline', formula: null },
  { topic: 'Water Cycle', subject: 'Geography', kind: 'process_diagram', formula: null },
  { topic: 'Demand and Supply', subject: 'Economics', kind: 'graph_chart', formula: 'Qd = Qs' },
  { topic: 'Python Loops', subject: 'Programming', kind: 'code_walkthrough', code: 'for i in range(5):\n    print(i)' },
  { topic: 'English Tenses', subject: 'English', kind: 'comparison', formula: null },
  { topic: 'Crop Cultivation', subject: 'Agriculture', kind: 'process_diagram', formula: null },
  { topic: 'Database Normalisation', subject: 'Computer Science', kind: 'concept_map', formula: null },
];

for (let i = 0; i < TEN_TOPICS.length; i++) {
  const item = TEN_TOPICS[i];
  t(`${i + 1}. ${item.topic} (${item.subject}) video plan validation`, async () => {
    const res = await planVideoLesson(
      { topicText: item.topic, studentLevel: 'beginner', outputLanguage: 'English', durationPreference: 'standard' },
      {
        maxRetries: 0,
        aiCaller: async () =>
          JSON.stringify({
            topic: item.topic,
            subject: item.subject,
            video_title: `${item.topic} Explained`,
            video_title_i18n: { en: `${item.topic} Explained`, ta: `${item.topic} விளக்கம்` },
            teaching_style: `${item.subject} visual storytelling`,
            learning_objectives: [`Understand core principles of ${item.topic}`],
            introduction: `Welcome to ${item.topic}.`,
            summary: `Key takeaways of ${item.topic}.`,
            scenes: [
              {
                scene_number: 1,
                title: `Intro to ${item.topic}`,
                duration_seconds: 10,
                narration: `Today we explore ${item.topic} in ${item.subject}.`,
                narration_i18n: { en: `Today we explore ${item.topic}.`, ta: `இன்று ${item.topic} பற்றி பார்ப்போம்.` },
                caption: `Intro: ${item.topic}`,
                caption_i18n: { en: `Intro: ${item.topic}`, ta: `அறிமுகம்: ${item.topic}` },
                visual_kind: 'title_card',
                visual_description: 'Title card introducing topic',
                animation_instruction: 'Fade in title',
                motion: 'pulse',
                transition: 'fade',
                background_theme: 'sky',
                on_screen_labels: [item.topic, item.subject],
                key_points: ['Core idea', 'Why it matters'],
              },
              {
                scene_number: 2,
                title: `How ${item.topic} Works`,
                duration_seconds: 15,
                narration: `Here is the main visual explanation of ${item.topic}.`,
                caption: `Core visual for ${item.topic}`,
                visual_kind: item.kind,
                visual_description: `Main ${item.kind} visual`,
                animation_instruction: 'Highlight labels sequentially',
                motion: 'step_highlight',
                transition: 'slide',
                background_theme: 'teal',
                on_screen_labels: ['Input', 'Process', 'Result'],
                key_points: ['Step one', 'Step two'],
                formula: item.formula || null,
                code_snippet: item.code || null,
              },
              {
                scene_number: 3,
                title: 'Summary',
                duration_seconds: 10,
                narration: `Let us recap ${item.topic}.`,
                caption: `Recap of ${item.topic}`,
                visual_kind: 'summary_card',
                visual_description: 'Summary card',
                animation_instruction: 'Pulse key terms',
                motion: 'pulse',
                transition: 'zoom',
                background_theme: 'emerald',
                on_screen_labels: ['Recap', 'Practice'],
                key_points: ['Remember main rule'],
              },
            ],
          }),
      },
    );
    assert.equal(res.validation.valid, true);
    assert.equal(res.scenes.length, 3);
    assert.equal(res.estimated_duration_seconds, 35);
    assert.equal(res.scenes[1].visual_kind, item.kind);
    assert.equal(res.video_title_i18n?.ta, `${item.topic} விளக்கம்`);
    assert.ok(res.full_transcript.includes('Scene 1'));
    if (item.code) assert.equal(res.scenes[1].code_snippet, item.code);
    if (item.formula) assert.equal(res.scenes[1].formula, item.formula);
  });
}

// 11. Mode A & Mode B provider behavior
t('11. Mode A renders ready; Mode B unavailable falls back honestly', async () => {
  const status = getExternalVideoProviderStatus();
  assert.equal(status.configured, false);
  assert.equal(status.downloadable_tts_audio, false);

  const plan = await planVideoLesson(
    { topicText: 'Volcanoes', allowOfflineFallback: true },
    { forceOfflineFallback: true },
  );
  assert.equal(plan.generation_mode, 'offline_fallback');

  const jobA = renderVideoLesson({ plan, mode: 'browser' });
  assert.equal(jobA.status, 'ready');
  assert.equal(jobA.mode, 'browser');
  assert.equal(getVideoStatus(jobA.job_id).job_id, jobA.job_id);

  const jobB = renderVideoLesson({ plan, mode: 'external' });
  assert.equal(jobB.status, 'unavailable');
  assert.equal(jobB.fallback_mode, 'browser');
  assert.equal(jobB.video_url, null);
});

// 12. Retry recovery & 502 on persistent bad JSON
t('12. Retry recovery & 502 on persistent invalid JSON', async () => {
  let calls = 0;
  const okPlan = await planVideoLesson(
    { topicText: 'Atoms' },
    {
      maxRetries: 1,
      aiCaller: async () => {
        calls++;
        if (calls === 1) return 'NOT_JSON';
        return JSON.stringify({
          topic: 'Atoms',
          video_title: 'Inside an Atom',
          introduction: 'Intro',
          summary: 'Summary',
          scenes: [
            {
              scene_number: 1,
              title: 'Parts',
              duration_seconds: 12,
              narration: 'Protons, neutrons, and electrons.',
              caption: 'Protons, neutrons, electrons.',
              visual_kind: 'diagram',
              visual_description: 'Atom model',
              animation_instruction: 'Highlight shells',
              on_screen_labels: ['Proton', 'Neutron', 'Electron'],
              key_points: ['Nucleus holds protons and neutrons'],
            },
          ],
        });
      },
    },
  );
  assert.equal(calls, 2);
  assert.equal(okPlan.scenes.length, 1);

  await assert.rejects(
    () => planVideoLesson({ topicText: 'Broken' }, { maxRetries: 1, aiCaller: async () => '{bad' }),
    (err: { status?: number; code?: string }) => err.status === 502 && err.code === 'INVALID_AI_RESPONSE',
  );
});

// 13. HTTP integration tests + regressions on all 11 prior endpoints
t('13. HTTP /api/video/{plan,render,status/:id} & all prior endpoints', async () => {
  const port = 4325;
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
          assert.ok(h.endpoints.includes('/api/video/plan'));
          assert.ok(h.endpoints.includes('/api/video/render'));
          assert.ok(h.endpoints.includes('/api/video/status/:id'));
          ready = true;
          break;
        }
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(ready, 'Server failed to start');

    assert.equal((await fetch(`${base}/api/video/plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 400);
    assert.equal((await fetch(`${base}/api/video/plan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topicText: 'Cells' }) })).status, 503);

    const planRes = await fetch(`${base}/api/video/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topicText: 'Cells', allowOfflineFallback: true }),
    });
    assert.equal(planRes.status, 200);
    const plan = (await planRes.json()) as VideoPlanResult;

    const renderRes = await fetch(`${base}/api/video/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan, mode: 'browser' }),
    });
    assert.equal(renderRes.status, 200);
    const job = (await renderRes.json()) as { job_id: string; status: string };
    assert.equal(job.status, 'ready');

    const statusRes = await fetch(`${base}/api/video/status/${job.job_id}`);
    assert.equal(statusRes.status, 200);

    const missingRes = await fetch(`${base}/api/video/status/vid_does_not_exist`);
    assert.equal(missingRes.status, 404);

    const extRes = await fetch(`${base}/api/video/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan, mode: 'external' }),
    });
    assert.equal(extRes.status, 200);
    const extJob = (await extRes.json()) as { status: string; fallback_mode: string };
    assert.equal(extJob.status, 'unavailable');
    assert.equal(extJob.fallback_mode, 'browser');

    // Regressions on all 10 prior POST endpoints
    const priorPost = [
      '/api/concept/analyze',
      '/api/teaching/select',
      '/api/explanation/generate',
      '/api/visual/generate',
      '/api/learning/sequence',
      '/api/simulation/generate',
      '/api/simulation/validate',
      '/api/activity/generate',
      '/api/activity/evaluate',
      '/api/generate-simulator',
    ];
    for (const ep of priorPost) {
      const r = await fetch(`${base}${ep}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.ok(r.status === 400 || r.status === 503, `Regression ${ep}: expected 400/503, got ${r.status}`);
    }
    assert.equal((await fetch(`${base}/api/activity/progress`)).status, 200);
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
  console.log(`\nVideo Engine Tests: ${passed}/${cases.length} passed.`);
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
