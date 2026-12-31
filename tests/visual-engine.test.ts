/**
 * LabTouch — Universal Diagram & Educational Visual Engine Test Suite
 * Run with: npm run test:visual
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { compileMathExpression } from '../js/safe-math.js';
import { generateVisual } from '../server/visual/engine.js';

const TEN_VISUAL_CASES = [
  {
    label: '1. Python – For Loop Flowchart',
    visualType: 'flowchart',
    payload: {
      visual_necessary: true,
      necessity_reason: 'Shows iteration condition and loop body clearly.',
      topic: 'Python For Loop',
      subject: 'Computer Science',
      visuals: [
        {
          id: 'v1',
          visual_type: 'flowchart',
          title: 'Python for loop execution',
          title_i18n: { en: 'Python for loop execution', ta: 'Python for loop செயல்முறை' },
          description: 'Step-by-step execution flow.',
          layout: 'flow',
          components: [
            { id: 'n1', label: 'Start', label_i18n: { en: 'Start', ta: 'தொடக்கம்' }, type: 'start', description: 'Begin loop', stage: 1 },
            { id: 'n2', label: 'More items?', type: 'decision', description: 'Check iterable', stage: 2 },
            { id: 'n3', label: 'Run loop body', type: 'process', description: 'Execute indented block', stage: 3 },
            { id: 'n4', label: 'End', type: 'end', description: 'Loop finished', stage: 4 },
          ],
          relationships: [
            { from: 'n1', to: 'n2', label: null },
            { from: 'n2', to: 'n3', label: 'Yes' },
            { from: 'n3', to: 'n2', label: 'Next item' },
            { from: 'n2', to: 'n4', label: 'No' },
          ],
        },
      ],
    },
  },
  {
    label: '2. English – Sentence Structure Diagram',
    visualType: 'educational_diagram',
    payload: {
      visual_necessary: true,
      necessity_reason: 'Clarifies subject-verb-object structure.',
      topic: 'Sentence Structure',
      subject: 'English Grammar',
      visuals: [
        {
          id: 'v1',
          visual_type: 'educational_diagram',
          title: 'Present Perfect Structure',
          description: 'Shows parts of a sentence.',
          components: [
            { id: 's', label: 'Subject', type: 'input', description: 'Who acts' },
            { id: 'h', label: 'have / has', type: 'process', description: 'Helping verb' },
            { id: 'v', label: 'Past Participle', type: 'output', description: 'V3 verb form' },
          ],
          relationships: [
            { from: 's', to: 'h', label: 'agrees with' },
            { from: 'h', to: 'v', label: 'followed by' },
          ],
        },
      ],
    },
  },
  {
    label: '3. Biology – Human Heart Diagram',
    visualType: 'educational_diagram',
    payload: {
      visual_necessary: true,
      necessity_reason: 'Shows chambers and blood flow.',
      topic: 'Human Heart',
      subject: 'Biology',
      visuals: [
        {
          id: 'v1',
          visual_type: 'educational_diagram',
          title: 'Four Chambers of the Heart',
          description: 'Blood flow through chambers.',
          components: [
            { id: 'ra', label: 'Right Atrium', type: 'input', description: 'Receives deoxygenated blood' },
            { id: 'rv', label: 'Right Ventricle', type: 'process', description: 'Pumps to lungs' },
            { id: 'la', label: 'Left Atrium', type: 'input', description: 'Receives oxygenated blood' },
            { id: 'lv', label: 'Left Ventricle', type: 'output', description: 'Pumps to body' },
          ],
          relationships: [
            { from: 'ra', to: 'rv', label: 'valve' },
            { from: 'la', to: 'lv', label: 'valve' },
          ],
        },
      ],
    },
  },
  {
    label: '4. History – Indian Independence Timeline',
    visualType: 'timeline',
    payload: {
      visual_necessary: true,
      necessity_reason: 'Chronological milestones clarify cause and effect.',
      topic: 'Indian Independence Movement',
      subject: 'History',
      visuals: [
        {
          id: 'v1',
          visual_type: 'timeline',
          title: 'Key Milestones (1857–1947)',
          description: 'Chronological order of key events.',
          components: [],
          relationships: [],
          // Intentionally out-of-order to test automatic chronological sorting + warning!
          timeline_events: [
            { id: 'e3', date_label: '1947', sort_year: 1947, title: 'Independence', description: 'End of British rule' },
            { id: 'e1', date_label: '1857', sort_year: 1857, title: 'First Uprising', description: 'Revolt of 1857' },
            { id: 'e2', date_label: '1930', sort_year: 1930, title: 'Dandi March', description: 'Salt Satyagraha' },
          ],
        },
      ],
    },
  },
  {
    label: '5. Geography – Water Cycle Diagram',
    visualType: 'process_diagram',
    payload: {
      visual_necessary: true,
      necessity_reason: 'Cycle shows repeating water states.',
      topic: 'Water Cycle',
      subject: 'Geography',
      visuals: [
        {
          id: 'v1',
          visual_type: 'process_diagram',
          title: 'Water Cycle',
          description: 'Evaporation, condensation, precipitation, collection.',
          layout: 'cycle',
          components: [
            { id: 'p1', label: 'Evaporation', label_i18n: { en: 'Evaporation', ta: 'ஆவியாதல்' }, type: 'input', description: 'Liquid becomes vapor', stage: 1 },
            { id: 'p2', label: 'Condensation', label_i18n: { en: 'Condensation', ta: 'குளிர்ந்து ஒடுங்குதல்' }, type: 'process', description: 'Vapor forms clouds', stage: 2 },
            { id: 'p3', label: 'Precipitation', label_i18n: { en: 'Precipitation', ta: 'மழைப் பொழிவு' }, type: 'output', description: 'Rain falls down', stage: 3 },
          ],
          relationships: [
            { from: 'p1', to: 'p2', label: 'cools' },
            { from: 'p2', to: 'p3', label: 'heavy drops' },
            { from: 'p3', to: 'p1', label: 'repeats' },
          ],
        },
      ],
    },
  },
  {
    label: '6. Economics – Supply and Demand Graph',
    visualType: 'graph_chart',
    payload: {
      visual_necessary: true,
      necessity_reason: 'Plots equilibrium intersection accurately.',
      topic: 'Supply and Demand',
      subject: 'Economics',
      visuals: [
        {
          id: 'v1',
          visual_type: 'graph_chart',
          title: 'Market Equilibrium',
          description: 'Supply & Demand linear curves.',
          components: [],
          relationships: [],
          graph: {
            kind: 'function',
            x_label: 'Quantity (Q)',
            y_label: 'Price (₹)',
            x_min: 0,
            x_max: 100,
            y_min: 0,
            y_max: 100,
            series: [
              { id: 'd', label: 'Demand', function_expr: '100 - x' },
              { id: 's', label: 'Supply', function_expr: 'x' },
            ],
            annotations: [{ x: 50, y: 50, label: 'E (50, 50)' }],
          },
        },
      ],
    },
  },
  {
    label: '7. Agriculture – Seed Germination Process',
    visualType: 'process_diagram',
    payload: {
      visual_necessary: true,
      necessity_reason: 'Shows growth stages clearly.',
      topic: 'Seed Germination',
      subject: 'Agriculture',
      visuals: [
        {
          id: 'v1',
          visual_type: 'process_diagram',
          title: 'Seed Germination Stages',
          description: 'From dry seed to young seedling.',
          layout: 'process',
          components: [
            { id: 'g1', label: 'Imbibition', type: 'start', description: 'Absorbs water', stage: 1 },
            { id: 'g2', label: 'Radicle', type: 'process', description: 'First root emerges', stage: 2 },
            { id: 'g3', label: 'Seedling', type: 'end', description: 'First leaves appear', stage: 3 },
          ],
          relationships: [
            { from: 'g1', to: 'g2', label: 'swells' },
            { from: 'g2', to: 'g3', label: 'grows' },
          ],
        },
      ],
    },
  },
  {
    label: '8. Physics – Electrical Circuit Diagram',
    visualType: 'educational_diagram',
    payload: {
      visual_necessary: true,
      necessity_reason: 'Shows closed loop connecting battery, switch, and bulb.',
      topic: 'Electrical Circuit',
      subject: 'Physics',
      visuals: [
        {
          id: 'v1',
          visual_type: 'educational_diagram',
          title: 'Simple Series Circuit',
          description: 'Basic closed circuit.',
          components: [
            { id: 'bat', label: 'Battery (6 V)', type: 'input', description: 'Voltage source' },
            { id: 'sw', label: 'Switch', type: 'decision', description: 'Opens or closes loop' },
            { id: 'res', label: 'Resistor (3 Ω)', type: 'process', description: 'Limits current to 2 A' },
          ],
          relationships: [
            { from: 'bat', to: 'sw', label: 'wire' },
            { from: 'sw', to: 'res', label: 'current' },
            { from: 'res', to: 'bat', label: 'return' },
          ],
        },
      ],
    },
  },
  {
    label: '9. Mathematics – Quadratic Function Graph',
    visualType: 'graph_chart',
    payload: {
      visual_necessary: true,
      necessity_reason: 'Plots parabola vertex and roots accurately.',
      topic: 'Quadratic Function',
      subject: 'Mathematics',
      visuals: [
        {
          id: 'v1',
          visual_type: 'graph_chart',
          title: 'y = x^2 - 4x + 3',
          description: 'Parabola with roots at x=1 and x=3.',
          components: [],
          relationships: [],
          graph: {
            kind: 'function',
            x_label: 'x',
            y_label: 'y',
            x_min: -1,
            x_max: 5,
            series: [{ id: 'q', label: 'x² - 4x + 3', function_expr: 'x^2 - 4*x + 3' }],
            annotations: [{ x: 2, y: -1, label: 'Vertex (2, -1)' }],
          },
        },
      ],
    },
  },
  {
    label: '10. Computer Science – Database Architecture Diagram',
    visualType: 'educational_diagram',
    payload: {
      visual_necessary: true,
      necessity_reason: 'Shows client-server-storage tiers.',
      topic: 'Database Architecture',
      subject: 'Computer Science',
      visuals: [
        {
          id: 'v1',
          visual_type: 'educational_diagram',
          title: 'Three-Tier Database Architecture',
          description: 'Presentation, logic, and storage layers.',
          components: [
            { id: 'c', label: 'Client App', type: 'input', description: 'User interface' },
            { id: 'a', label: 'API Server', type: 'process', description: 'Business rules & queries' },
            { id: 'd', label: 'Database', type: 'output', description: 'Persistent tables' },
          ],
          relationships: [
            { from: 'c', to: 'a', label: 'requests' },
            { from: 'a', to: 'd', label: 'SQL' },
          ],
        },
      ],
    },
  },
];

async function run() {
  let passed = 0;
  const check = (msg: string) => {
    passed++;
    console.log(`PASS [${passed}]: ${msg}`);
  };

  // --- 1. Safe Math Evaluator accuracy (zero eval) ---
  const quad = compileMathExpression('x^2 - 4*x + 3');
  assert.ok(quad);
  assert.equal(quad(1), 0);
  assert.equal(quad(2), -1);
  assert.equal(quad(3), 0);
  const imp = compileMathExpression('2x + 1');
  assert.ok(imp && imp(4) === 9);
  assert.equal(compileMathExpression('sqrt(16)')!(0), 4);
  assert.equal(compileMathExpression('window.alert(1)'), null);
  assert.equal(compileMathExpression('alert(1)'), null);
  check('Safe math evaluator plots exact quadratics and blocks unsafe tokens');

  // --- 2. All 10 required topics ---
  for (const tc of TEN_VISUAL_CASES) {
    const res = await generateVisual(
      { topicText: tc.label, visualType: tc.visualType },
      { aiCaller: async () => JSON.stringify(tc.payload) },
    );
    assert.equal(res.visual_necessary, true);
    assert.equal(res.visuals[0].visual_type, tc.visualType);
    assert.equal(res.validation.valid, true);
    if (tc.visualType === 'timeline') {
      const years = res.visuals[0].timeline_events!.map((e) => e.sort_year);
      assert.deepEqual(years, [1857, 1930, 1947]);
      assert.ok(res.validation.warnings.some((w) => w.includes('chronological')));
    }
    check(`Visual validated: ${tc.label}`);
  }

  // --- 3. Map bounds checking + Comparison renderer schema + Concept Map ---
  const mapRes = await generateVisual(
    { topicText: 'India Map', visualType: 'map' },
    {
      aiCaller: async () =>
        JSON.stringify({
          visual_necessary: true,
          necessity_reason: 'Shows key locations.',
          topic: 'Key Indian Cities',
          visuals: [
            {
              id: 'm1',
              visual_type: 'map',
              title: 'Sample Coordinates',
              description: 'Lat/lon markers.',
              components: [],
              relationships: [],
              map_data: {
                region: 'india',
                markers: [
                  { id: 'che', label: 'Chennai', label_i18n: { en: 'Chennai', ta: 'சென்னை' }, lat: 13.08, lon: 80.27, description: 'Capital of Tamil Nadu' },
                  { id: 'bad', label: 'Invalid', lat: 120, lon: 80, description: 'Out of bounds' },
                ],
                routes: [],
              },
            },
          ],
        }),
    },
  );
  assert.equal(mapRes.visuals[0].map_data!.markers.length, 1);
  assert.equal(mapRes.visuals[0].map_data!.markers[0].label_i18n?.ta, 'சென்னை');
  assert.ok(mapRes.validation.warnings.some((w) => w.includes('out-of-bounds')));
  check('Map validator keeps valid coords, preserves Tamil labels, rejects out-of-bounds');

  const cmpRes = await generateVisual(
    { topicText: 'RAM vs ROM', visualType: 'comparison' },
    {
      aiCaller: async () =>
        JSON.stringify({
          visual_necessary: true,
          necessity_reason: 'Side-by-side comparison.',
          topic: 'RAM vs ROM',
          visuals: [
            {
              id: 'c1',
              visual_type: 'comparison',
              title: 'RAM vs ROM',
              description: 'Differences.',
              components: [],
              relationships: [],
              comparison_data: {
                left_title: 'RAM',
                right_title: 'ROM',
                rows: [{ criterion: 'Volatility', left: 'Volatile', right: 'Non-volatile' }],
              },
            },
          ],
        }),
    },
  );
  assert.equal(cmpRes.visuals[0].comparison_data!.rows.length, 1);
  check('Comparison visual spec validated cleanly');

  // --- 4. Dangling edge & unsafe expression pruning + retry recovery ---
  let attempts = 0;
  const retryRes = await generateVisual(
    { topicText: 'Loop' },
    {
      aiCaller: async () => {
        attempts++;
        if (attempts === 1) return '{not json';
        return JSON.stringify({
          visual_necessary: true,
          necessity_reason: 'Clarifies links.',
          topic: 'Test',
          visuals: [
            {
              id: 'v1',
              visual_type: 'concept_map',
              title: 'Test Map',
              description: 'Desc',
              components: [
                { id: 'a', label: 'A', type: 'main', description: null },
                { id: 'b', label: 'B', type: 'supporting', description: null },
              ],
              relationships: [
                { from: 'a', to: 'b', label: 'ok' },
                { from: 'a', to: 'a', label: 'self' },
                { from: 'a', to: 'ghost', label: 'bad' },
              ],
            },
          ],
        });
      },
    },
  );
  assert.equal(attempts, 2);
  assert.equal(retryRes.visuals[0].relationships.length, 1);
  check('Retry recovery works; self-loops and dangling edges pruned');

  // --- 5. visual_necessary: false + invalid visualType (400) + offline fallback ---
  const unnecessary = await generateVisual(
    { topicText: 'Simple greeting' },
    { aiCaller: async () => JSON.stringify({ visual_necessary: false, necessity_reason: 'Plain text suffices.', topic: 'Greeting', visuals: [] }) },
  );
  assert.equal(unnecessary.visual_necessary, false);
  await assert.rejects(
    () => generateVisual({ topicText: 'X', visualType: 'hologram' }),
    (err: unknown) => (err as { status?: number }).status === 400,
  );
  const offline = await generateVisual(
    { topicText: 'Water Cycle', allowOfflineFallback: true },
    { forceOfflineFallback: true },
  );
  assert.equal(offline.generation_mode, 'offline_fallback');
  check('Handles visual_necessary=false, rejects invalid visualType (400), offline fallback works');

  // --- 6. Live HTTP endpoint tests + regressions ---
  const proc = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts', '--prod'], {
    env: {
      ...process.env,
      PORT: '3086',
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
    const health = await (await fetch('http://localhost:3086/api/health')).json();
    assert.ok(health.endpoints.includes('/api/visual/generate'));
    assert.equal((await fetch('http://localhost:3086/api/visual/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400);
    assert.equal((await fetch('http://localhost:3086/api/visual/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ topicText: 'Heart' }) })).status, 503);
    const offHttp = await fetch('http://localhost:3086/api/visual/generate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topicText: 'Heart', allowOfflineFallback: true }),
    });
    assert.equal(offHttp.status, 200);
    // Regression checks on all prior APIs
    for (const ep of ['/api/concept/analyze', '/api/teaching/select', '/api/explanation/generate', '/api/generate-simulator']) {
      assert.equal((await fetch('http://localhost:3086' + ep, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400, ep);
    }
    check('HTTP /api/visual/generate (400/503/200) and all 4 prior endpoints intact');
  } finally {
    proc.kill();
  }

  console.log(`\nALL ${passed} VISUAL ENGINE CHECKS PASSED.`);
}

run().catch((err) => {
  console.error('VISUAL TEST FAILED:', err);
  process.exit(1);
});
