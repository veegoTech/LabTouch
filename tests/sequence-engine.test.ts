/**
 * LabTouch — Universal Step-by-Step & Animation Engine Test Suite
 * Run with: npm run test:sequence
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateLearningSequence } from '../server/sequence/engine.js';
import { type VisualSpec } from '../server/visual/types.js';

const TEN_SEQUENCES = [
  {
    label: '1. Python – For Loop Execution',
    type: 'program_execution',
    animation: true,
    steps: [
      { step_number: 1, title: 'Initialise loop', explanation: 'Set iterable [10, 20, 30].', state: { index: 0, item: null }, active_code_or_formula: 'nums = [10, 20, 30]', visual_state: { stage_index: 1, phase: 'init' }, highlighted_components: ['n1'], transition: { effect: 'fade', duration_ms: 350, auto_advance_ms: 3000 }, student_takeaway: 'Iteration starts from the first item.' },
      { step_number: 2, title: 'Execute body', explanation: 'Print current value 10.', state: { index: 0, item: 10 }, active_code_or_formula: 'print(x)', visual_state: { stage_index: 2, phase: 'run' }, highlighted_components: ['n2'], transition: { effect: 'highlight', duration_ms: 400, auto_advance_ms: 3000 }, student_takeaway: 'The body runs once per element.', checkpoint: { question: 'What prints first?', answer: '10' } },
      { step_number: 3, title: 'Advance & terminate', explanation: 'Move past 30 and exit loop.', state: { index: 3, item: null }, active_code_or_formula: '# loop ends', visual_state: { stage_index: 3, phase: 'end' }, highlighted_components: ['n3'], transition: { effect: 'pulse', duration_ms: 400, auto_advance_ms: 3000 }, student_takeaway: 'Loop stops when no items remain.' },
    ],
  },
  {
    label: '2. English – Sentence Construction Process',
    type: 'language_construction',
    animation: false,
    steps: [
      { step_number: 1, title: 'Choose Subject', explanation: 'Pick who performs the action.', state: { part: 'She' }, active_code_or_formula: 'Subject = She', visual_state: { stage_index: 1, phase: 'subject' }, highlighted_components: [], transition: { effect: 'slide', duration_ms: 350, auto_advance_ms: 3200 }, student_takeaway: 'Singular subjects take "has".' },
      { step_number: 2, title: 'Add Auxiliary + V3', explanation: 'Combine has + finished.', state: { sentence: 'She has finished' }, active_code_or_formula: 'She + has + finished', visual_state: { stage_index: 2, phase: 'verb' }, highlighted_components: [], transition: { effect: 'highlight', duration_ms: 350, auto_advance_ms: 3200 }, student_takeaway: 'Use past participle after has/have.' },
    ],
  },
  {
    label: '3. Biology – Photosynthesis',
    type: 'scientific_process',
    animation: true,
    steps: [
      { step_number: 1, title: 'Absorb Sunlight', title_i18n: { en: 'Absorb Sunlight', ta: 'சூரிய ஒளி உறிஞ்சுதல்' }, explanation: 'Chlorophyll traps light energy.', explanation_i18n: { en: 'Chlorophyll traps light energy.', ta: 'பச்சையம் சூரிய ஒளியை உறிஞ்சுகிறது.' }, state: { input: 'light' }, active_code_or_formula: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂', visual_state: { stage_index: 1, phase: 'light' }, highlighted_components: [], transition: { effect: 'pulse', duration_ms: 450, auto_advance_ms: 3500 }, student_takeaway: 'Sunlight powers the reaction.' },
      { step_number: 2, title: 'Produce Glucose & O₂', explanation: 'Carbon dioxide becomes sugar and oxygen is released.', state: { output: 'glucose + O₂' }, visual_state: { stage_index: 2, phase: 'output' }, highlighted_components: [], transition: { effect: 'fade', duration_ms: 450, auto_advance_ms: 3500 }, student_takeaway: 'Plants store energy as glucose.' },
    ],
  },
  {
    label: '4. History – Indian Independence Timeline',
    type: 'historical_progression',
    animation: true,
    steps: [
      { step_number: 1, title: '1857 Uprising', explanation: 'First major revolt against Company rule.', state: { year: 1857 }, visual_state: { stage_index: 1, phase: '1857' }, highlighted_components: [], transition: { effect: 'slide', duration_ms: 400, auto_advance_ms: 3800 }, student_takeaway: 'Marked the start of organized resistance.' },
      { step_number: 2, title: '1930 Dandi March', explanation: 'Non-violent protest against salt tax.', state: { year: 1930 }, visual_state: { stage_index: 2, phase: '1930' }, highlighted_components: [], transition: { effect: 'slide', duration_ms: 400, auto_advance_ms: 3800 }, student_takeaway: 'Mobilized millions peacefully.' },
      { step_number: 3, title: '1947 Independence', explanation: 'India became independent on 15 August.', state: { year: 1947 }, visual_state: { stage_index: 3, phase: '1947' }, highlighted_components: [], transition: { effect: 'pulse', duration_ms: 450, auto_advance_ms: 3800 }, student_takeaway: 'Ended British colonial rule.' },
    ],
  },
  {
    label: '5. Geography – Water Cycle',
    type: 'scientific_process',
    animation: true,
    steps: [
      { step_number: 1, title: 'Evaporation', explanation: 'Surface water warms into vapor.', state: { phase: 'gas' }, visual_state: { stage_index: 1, phase: 'evaporation' }, highlighted_components: [], transition: { effect: 'slide', duration_ms: 400, auto_advance_ms: 3200 }, student_takeaway: 'Solar heat drives evaporation.' },
      { step_number: 2, title: 'Condensation', explanation: 'Cooling vapor forms clouds.', state: { phase: 'droplets' }, visual_state: { stage_index: 2, phase: 'condensation' }, highlighted_components: [], transition: { effect: 'fade', duration_ms: 400, auto_advance_ms: 3200 }, student_takeaway: 'Clouds form from condensed droplets.' },
      { step_number: 3, title: 'Precipitation', explanation: 'Rain returns water to land.', state: { phase: 'liquid' }, visual_state: { stage_index: 3, phase: 'rain' }, highlighted_components: [], transition: { effect: 'slide', duration_ms: 400, auto_advance_ms: 3200 }, student_takeaway: 'Gravity pulls rain downward.' },
    ],
  },
  {
    label: '6. Economics – Supply and Demand',
    type: 'business_workflow',
    animation: true,
    steps: [
      { step_number: 1, title: 'Demand Increases', explanation: 'More buyers want the good at every price.', state: { demand: '+15', price: 'rising' }, visual_state: { stage_index: 1, phase: 'shift' }, highlighted_components: [], transition: { effect: 'highlight', duration_ms: 400, auto_advance_ms: 3500 }, student_takeaway: 'Upward demand shift pressures price up.' },
      { step_number: 2, title: 'New Equilibrium', explanation: 'Market settles at higher price and quantity.', state: { price: '₹65', qty: 65 }, visual_state: { stage_index: 2, phase: 'equilibrium' }, highlighted_components: [], transition: { effect: 'pulse', duration_ms: 400, auto_advance_ms: 3500 }, student_takeaway: 'At equilibrium Qd equals Qs.' },
    ],
  },
  {
    label: '7. Agriculture – Seed Germination',
    type: 'agricultural_process',
    animation: true,
    steps: [
      { step_number: 1, title: 'Water Absorption', explanation: 'Seed swells with water (imbibition).', state: { moisture: 'high' }, visual_state: { stage_index: 1, phase: 'imbibition' }, highlighted_components: [], transition: { effect: 'fade', duration_ms: 400, auto_advance_ms: 3400 }, student_takeaway: 'Water wakes dormant enzymes.' },
      { step_number: 2, title: 'Root & Shoot Emerge', explanation: 'Radicle grows downward, plumule upward.', state: { stage: 'sprout' }, visual_state: { stage_index: 2, phase: 'growth' }, highlighted_components: [], transition: { effect: 'slide', duration_ms: 400, auto_advance_ms: 3400 }, student_takeaway: 'Roots anchor before leaves open.' },
    ],
  },
  {
    label: '8. Physics – Projectile Motion',
    type: 'physics_motion',
    animation: true,
    steps: [
      { step_number: 1, title: 'Launch', explanation: 'Object starts with initial velocity v₀ at angle θ.', state: { t: 0, vy: 'positive' }, active_code_or_formula: 'vx = v₀ cos θ', visual_state: { stage_index: 1, phase: 'launch' }, highlighted_components: [], transition: { effect: 'slide', duration_ms: 350, auto_advance_ms: 3000 }, student_takeaway: 'Horizontal velocity stays constant without drag.' },
      { step_number: 2, title: 'Peak Height', explanation: 'Vertical velocity reaches zero briefly.', state: { vy: 0 }, active_code_or_formula: 'vy = 0', visual_state: { stage_index: 2, phase: 'peak' }, highlighted_components: [], transition: { effect: 'pulse', duration_ms: 350, auto_advance_ms: 3000 }, student_takeaway: 'Gravity still acts downward at the peak.' },
    ],
  },
  {
    label: '9. Mathematics – Quadratic Equation Solving',
    type: 'math_derivation',
    animation: true,
    steps: [
      { step_number: 1, title: 'Identify Coefficients', explanation: 'Read a=1, b=-4, c=3 from x²-4x+3=0.', state: { a: 1, b: -4, c: 3 }, active_code_or_formula: 'x² - 4x + 3 = 0', visual_state: { stage_index: 1, phase: 'setup' }, highlighted_components: [], transition: { effect: 'fade', duration_ms: 350, auto_advance_ms: 3500 }, student_takeaway: 'Match standard form ax²+bx+c=0.' },
      { step_number: 2, title: 'Compute Discriminant', explanation: 'Calculate Δ = (-4)² - 4(1)(3) = 4.', state: { discriminant: 4 }, active_code_or_formula: 'Δ = b² - 4ac = 4', visual_state: { stage_index: 2, phase: 'discriminant' }, highlighted_components: [], transition: { effect: 'highlight', duration_ms: 350, auto_advance_ms: 3500 }, student_takeaway: 'Positive Δ gives two distinct real roots.' },
      { step_number: 3, title: 'Find Roots', explanation: 'Apply formula to get x = 3 and x = 1.', state: { x1: 1, x2: 3 }, active_code_or_formula: 'x = (4 ± 2) / 2', visual_state: { stage_index: 3, phase: 'roots' }, highlighted_components: [], transition: { effect: 'pulse', duration_ms: 350, auto_advance_ms: 3500 }, student_takeaway: 'Substitute back to verify both roots equal 0.' },
    ],
  },
  {
    label: '10. Computer Science – Binary Search',
    type: 'logical_algorithm',
    animation: true,
    steps: [
      { step_number: 1, title: 'Set Bounds', explanation: 'low = 0, high = 6 on sorted array.', state: { low: 0, high: 6, mid: 3 }, active_code_or_formula: 'mid = (low + high) // 2', visual_state: { stage_index: 1, phase: 'bounds' }, highlighted_components: [], transition: { effect: 'highlight', duration_ms: 350, auto_advance_ms: 3000 }, student_takeaway: 'Binary search requires sorted input.' },
      { step_number: 2, title: 'Halve Search Space', explanation: 'Compare target with arr[mid] and discard half.', state: { remaining: 3 }, visual_state: { stage_index: 2, phase: 'halve' }, highlighted_components: [], transition: { effect: 'slide', duration_ms: 350, auto_advance_ms: 3000 }, student_takeaway: 'Runs in O(log n) time.' },
    ],
  },
];

async function run() {
  let passed = 0;
  const check = (msg: string) => {
    passed++;
    console.log(`PASS [${passed}]: ${msg}`);
  };

  // --- 1. Test all 10 required topics + sync highlight pruning ---
  const loopVisual: VisualSpec = {
    id: 'v1',
    topic: 'Python for loop',
    visual_type: 'flowchart',
    title: 'Loop Flow',
    description: 'Loop diagram',
    layout: 'flow',
    components: [
      { id: 'n1', label: 'Start', type: 'start', description: null },
      { id: 'n2', label: 'Body', type: 'process', description: null },
      { id: 'n3', label: 'End', type: 'end', description: null },
    ],
    relationships: [],
    labels: ['Start', 'Body', 'End'],
    accuracy_notes: [],
  };

  for (const t of TEN_SEQUENCES) {
    const res = await generateLearningSequence(
      { topicText: t.label, visual: t.type === 'program_execution' ? loopVisual : undefined },
      {
        aiCaller: async () =>
          JSON.stringify({
            sequence_necessary: true,
            necessity_reason: 'Sequential breakdown aids understanding.',
            animation_useful: t.animation,
            topic: t.label,
            subject: 'Subject',
            sequence_type: t.type,
            steps: t.steps,
          }),
      },
    );
    assert.equal(res.sequence_necessary, true);
    assert.equal(res.total_steps, t.steps.length);
    assert.equal(res.animation_config.respects_reduced_motion, true);
    assert.deepEqual(res.animation_config.allowed_speeds, [0.5, 1, 1.5, 2]);
    if (t.type === 'program_execution') {
      assert.equal(res.animation_config.uses_visual_sync, true);
      assert.deepEqual(res.steps[0].highlighted_components, ['n1']);
      assert.ok(res.steps[1].checkpoint !== null);
    }
    if (t.label.includes('Photosynthesis')) {
      assert.equal(res.steps[0].title_i18n?.ta, 'சூரிய ஒளி உறிஞ்சுதல்');
    }
    check(`Sequence validated: ${t.label}`);
  }

  // --- 2. Invalid component ID pruning + duration clamping + retry ---
  let attempts = 0;
  const cleaned = await generateLearningSequence(
    { topicText: 'Loop', visual: loopVisual },
    {
      aiCaller: async () => {
        attempts++;
        if (attempts === 1) return '{bad json';
        return JSON.stringify({
          sequence_necessary: true,
          necessity_reason: 'ok',
          animation_useful: true,
          topic: 'Loop',
          sequence_type: 'program_execution',
          steps: [
            {
              step_number: 99,
              title: 'Step',
              explanation: 'Runs step.',
              highlighted_components: ['n1', 'ghost_id'],
              transition: { effect: 'slide', duration_ms: 99999, auto_advance_ms: 10 },
            },
          ],
        });
      },
    },
  );
  assert.equal(attempts, 2);
  assert.equal(cleaned.steps[0].step_number, 1);
  assert.deepEqual(cleaned.steps[0].highlighted_components, ['n1']);
  assert.equal(cleaned.steps[0].transition.duration_ms, 1200);
  assert.equal(cleaned.steps[0].transition.auto_advance_ms, 1500);
  assert.ok(cleaned.warnings.some((w) => w.includes('ghost_id')));
  check('Retry recovery, ID pruning, step renumbering & duration clamping');

  // --- 3. sequence_necessary: false + offline fallback ---
  const unnecessary = await generateLearningSequence(
    { topicText: 'Capital of France' },
    {
      aiCaller: async () =>
        JSON.stringify({
          sequence_necessary: false,
          necessity_reason: 'Single factual answer.',
          animation_useful: false,
          topic: 'Capital of France',
          sequence_type: 'general_sequence',
          steps: [],
        }),
    },
  );
  assert.equal(unnecessary.sequence_necessary, false);
  assert.equal(unnecessary.total_steps, 0);

  const offline = await generateLearningSequence(
    { topicText: 'Loop', visual: loopVisual, allowOfflineFallback: true },
    { forceOfflineFallback: true },
  );
  assert.equal(offline.generation_mode, 'offline_fallback');
  assert.equal(offline.total_steps, 3);
  check('Handles sequence_necessary=false and honest offline fallback from visual');

  // --- 4. Live HTTP endpoint tests + all 5 prior API regressions ---
  const proc = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts', '--prod'], {
    env: {
      ...process.env,
      PORT: '3084',
      AI_PROVIDER: 'auto',
      GEMINI_API_KEY: '',
      GROQ_API_KEY: '',
      OPENROUTER_API_KEY: '',
      OLLAMA_ENABLED: 'false',
      OLLAMA_MODEL: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), 8000);
    proc.stdout.on('data', (d) => {
      if (d.toString().includes('LabTouch server running')) {
        clearTimeout(t);
        resolve();
      }
    });
    proc.on('exit', (c) => {
      clearTimeout(t);
      reject(new Error(`exited ${c}`));
    });
  });

  try {
    const health = await (await fetch('http://localhost:3084/api/health')).json();
    assert.ok(health.endpoints.includes('/api/learning/sequence'));
    assert.equal((await fetch('http://localhost:3084/api/learning/sequence', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400);
    assert.equal((await fetch('http://localhost:3084/api/learning/sequence', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ topicText: 'Photosynthesis' }) })).status, 503);
    const offHttp = await fetch('http://localhost:3084/api/learning/sequence', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topicText: 'Loop', visual: loopVisual, allowOfflineFallback: true }),
    });
    assert.equal(offHttp.status, 200);
    for (const ep of ['/api/concept/analyze', '/api/teaching/select', '/api/explanation/generate', '/api/visual/generate', '/api/generate-simulator']) {
      assert.equal((await fetch('http://localhost:3084' + ep, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400, ep);
    }
    check('HTTP /api/learning/sequence (400/503/200) and all 5 prior endpoints intact');
  } finally {
    proc.kill();
  }

  console.log(`\nALL ${passed} SEQUENCE ENGINE CHECKS PASSED.`);
}

run().catch((err) => {
  console.error('SEQUENCE TEST FAILED:', err);
  process.exit(1);
});
