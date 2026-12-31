/**
 * LabTouch — Universal Explanation Engine Test Suite
 * Run with: npm run test:explanation
 *
 * Tests:
 *  - All 10 required topics across all 3 student levels (Beginner/Intermediate/Advanced = 30 runs)
 *  - English & Tamil language output (preserving formulas/code/units)
 *  - Subject-aware structures (code blocks, grammar tables, formulas, visual references)
 *  - Prompt 2 -> Prompt 3 -> Prompt 4 integration & optional studentQuestion
 *  - Retry recovery, validation hygiene, honest offline fallback, and live HTTP routes
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateExplanation } from '../server/explanation/engine.js';
import { type StudentLevel } from '../server/teaching/types.js';

interface TopicCase {
  label: string;
  topic: string;
  subject: string;
  hasCode?: boolean;
  hasFormula?: boolean;
  hasTable?: boolean;
  visualMethod: string;
  visualEngine: string;
  variablesOrDates?: string[];
  tamilIntro?: string;
}

const TEN_TOPICS: TopicCase[] = [
  {
    label: '1. Python – For Loops',
    topic: 'Python for loops',
    subject: 'Computer Science',
    hasCode: true,
    visualMethod: 'interactive_simulation',
    visualEngine: 'simulation_engine',
    variablesOrDates: ['loop variable', 'range(n)', 'iteration index'],
    tamilIntro: 'ஒரே வேலையை பலமுறை செய்ய Python for loop உதவுகிறது.',
  },
  {
    label: '2. English – Present Perfect Tense',
    topic: 'Present Perfect Tense',
    subject: 'English Grammar',
    hasTable: true,
    visualMethod: 'comparison',
    visualEngine: 'diagram_engine',
    variablesOrDates: ['have/has + V3'],
    tamilIntro: 'கடந்த காலச் செயலை நிகழ்காலத்துடன் இணைக்க Present Perfect பயன்படுகிறது.',
  },
  {
    label: '3. Biology – Photosynthesis',
    topic: 'Photosynthesis',
    subject: 'Biology',
    hasFormula: true,
    visualMethod: 'diagram',
    visualEngine: 'diagram_engine',
    variablesOrDates: ['6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂'],
    tamilIntro: 'தாவரங்கள் சூரிய ஒளியைப் பயன்படுத்தி உணவைத் தயாரிக்கும் செயல்முறை ஒளிச்சேர்க்கை ஆகும்.',
  },
  {
    label: '4. History – Indian Independence Movement',
    topic: 'Indian Independence Movement',
    subject: 'History',
    visualMethod: 'timeline',
    visualEngine: 'diagram_engine',
    variablesOrDates: ['1857', '1930', '1942', '1947'],
    tamilIntro: '1857 முதல் 1947 வரை இந்திய மக்கள் சுதந்திரத்திற்காகப் போராடினர்.',
  },
  {
    label: '5. Geography – Water Cycle',
    topic: 'Water Cycle',
    subject: 'Geography',
    visualMethod: 'animation',
    visualEngine: 'animation_engine',
    variablesOrDates: ['Evaporation', 'Condensation', 'Precipitation'],
  },
  {
    label: '6. Economics – Supply and Demand',
    topic: 'Supply and Demand',
    subject: 'Economics',
    hasFormula: true,
    visualMethod: 'graphs_charts',
    visualEngine: 'diagram_engine',
    variablesOrDates: ['Price (P)', 'Quantity (Q)', 'Qd = Qs'],
  },
  {
    label: '7. Agriculture – Seed Germination',
    topic: 'Seed Germination',
    subject: 'Agriculture',
    visualMethod: 'animation',
    visualEngine: 'animation_engine',
    variablesOrDates: ['moisture', 'oxygen', 'temperature'],
  },
  {
    label: "8. Physics – Newton's Laws",
    topic: "Newton's Laws of Motion",
    subject: 'Physics',
    hasFormula: true,
    visualMethod: 'interactive_simulation',
    visualEngine: 'simulation_engine',
    variablesOrDates: ['F', 'm', 'a'],
  },
  {
    label: '9. Mathematics – Quadratic Equations',
    topic: 'Quadratic Equations',
    subject: 'Mathematics',
    hasFormula: true,
    visualMethod: 'graphs_charts',
    visualEngine: 'diagram_engine',
    variablesOrDates: ['a', 'b', 'c', 'b² - 4ac'],
  },
  {
    label: '10. Computer Science – Database Normalisation',
    topic: 'Database Normalisation',
    subject: 'Computer Science',
    hasTable: true,
    visualMethod: 'diagram',
    visualEngine: 'diagram_engine',
    variablesOrDates: ['1NF', '2NF', '3NF'],
  },
];

function makeMockExplanation(t: TopicCase, level: StudentLevel, lang: string) {
  const depthText =
    level === 'beginner'
      ? `Simple beginner explanation of ${t.topic}.`
      : level === 'intermediate'
        ? `Detailed intermediate breakdown of ${t.topic} with connections.`
        : `Rigorous advanced technical analysis of ${t.topic} and edge cases.`;

  const isTa = lang === 'Tamil';
  return {
    topic: t.topic,
    subject: t.subject,
    explanation: {
      introduction: isTa && t.tamilIntro ? t.tamilIntro : `${depthText} Let us explore why it matters.`,
      definition: `${t.topic} explained clearly at the ${level} level.`,
      importance: `Essential concept in ${t.subject}.`,
      how_it_works: `Underlying principle adapted for ${level} learners.`,
      key_terms: [{ term: t.topic.split(' ')[0], meaning: `Key term for ${t.topic}` }],
      sections: [
        {
          heading: isTa ? 'முக்கியக் கருத்து' : `How ${t.topic} works`,
          content: depthText,
          bullets: [`Point A (${level})`, `Point B (${level})`],
          formulas: t.hasFormula ? ['F = m × a'] : [],
          code_blocks: t.hasCode
            ? [{ language: 'python', caption: 'Loop example', code: 'for i in range(5):\n    print(i)' }]
            : [],
          table: t.hasTable
            ? {
                caption: 'Structure comparison',
                headers: ['Form', 'Example'],
                rows: [
                  ['Standard', 'Structured row'],
                  ['Check', 'Verified row'],
                ],
              }
            : null,
        },
      ],
      real_world_examples: [{ title: 'Everyday link', description: `Real-world use of ${t.topic}.` }],
      step_by_step: [
        { step: 1, title: 'Start', description: 'Identify inputs.' },
        { step: 2, title: 'Process', description: 'Apply rule.' },
      ],
      important_points: [`Remember the core rule of ${t.topic}.`],
      common_mistakes: [{ mistake: 'Skipping core assumptions', correction: 'Verify conditions first.' }],
      summary: `Quick revision: ${t.topic} (${level}).`,
    },
    visual_references: [
      {
        target_engine: t.visualEngine,
        method: t.visualMethod,
        title: `${t.topic} visual`,
        context: `Connects directly to the ${t.visualMethod} teaching method.`,
        key_items: [t.topic],
        variables_or_dates: t.variablesOrDates || [],
      },
    ],
    knowledge_check: [
      {
        question: isTa ? `${t.topic} எதை விளக்குகிறது?` : `What is the main idea of ${t.topic}?`,
        hint: isTa ? 'வரையறையைப் பாருங்கள்.' : 'Review the simple definition.',
        answer: `${t.topic} core principle.`,
      },
    ],
    learning_objectives: [`Explain ${t.topic} clearly at ${level} level.`],
    warnings: [],
  };
}

async function run() {
  let passed = 0;
  const check = (msg: string) => {
    passed++;
    console.log(`PASS [${passed}]: ${msg}`);
  };

  // --- 1. 10 topics × 3 levels = 30 combinations ---
  const levels: StudentLevel[] = ['beginner', 'intermediate', 'advanced'];
  let combos = 0;
  for (const t of TEN_TOPICS) {
    for (const lvl of levels) {
      const res = await generateExplanation(
        { topicText: t.topic, studentLevel: lvl, outputLanguage: 'English' },
        { aiCaller: async () => JSON.stringify(makeMockExplanation(t, lvl, 'English')) },
      );
      assert.equal(res.student_level, lvl);
      assert.equal(res.generation_mode, 'ai');
      assert.equal(res.language, 'English');
      assert.ok(res.explanation.summary?.includes(lvl));
      if (t.hasCode) assert.ok(res.explanation.sections[0].code_blocks.length === 1);
      if (t.hasFormula) assert.ok(res.explanation.sections[0].formulas.length >= 1);
      if (t.hasTable) assert.ok(res.explanation.sections[0].table !== null);
      assert.equal(res.visual_references[0].target_engine, t.visualEngine);
      combos++;
    }
  }
  assert.equal(combos, 30);
  check('All 10 topics validated across Beginner, Intermediate & Advanced (30 / 30)');

  // --- 2. Tamil output preserving code/formulas/symbols ---
  for (const t of TEN_TOPICS.slice(0, 4)) {
    const res = await generateExplanation(
      { topicText: t.topic, studentLevel: 'beginner', outputLanguage: 'Tamil' },
      { aiCaller: async () => JSON.stringify(makeMockExplanation(t, 'beginner', 'Tamil')) },
    );
    assert.equal(res.language, 'Tamil');
    assert.ok(/[\u0B80-\u0BFF]/.test(res.explanation.introduction || ''), `${t.label}: missing Tamil script`);
    if (t.hasCode) assert.ok(res.explanation.sections[0].code_blocks[0].code.includes('for i in range(5):'));
    if (t.hasFormula) assert.ok(res.explanation.sections[0].formulas.length >= 1);
  }
  check('Tamil output preserves Tamil prose + exact code/formula notation');

  // --- 3. Optional studentQuestion & teachingPlan forwarding ---
  let capturedPrompt = '';
  const qRes = await generateExplanation(
    {
      topicText: 'Photosynthesis',
      studentQuestion: 'Why do leaves look green?',
      concept: { identification: { topic: 'Photosynthesis', subject: 'Biology', subtopics: ['Chlorophyll'], concept_categories: ['scientific'], academic_level: null, difficulty: 'beginner', subtopic: null, terminology: [] } },
      teachingPlan: {
        topic: 'Photosynthesis',
        teaching_plan: {
          primary_methods: [
            {
              method: 'diagram',
              label: 'Diagram',
              priority: 1,
              tier: 'primary',
              scores: { relevance_score: 90, educational_value: 90, concept_suitability: 90, interaction_value: 50, complexity_suitability: 90, overall_score: 86 },
              reason: 'Shows inputs/outputs.',
              downstream_brief: { target_engine: 'diagram_engine', goal: 'Label chloroplast', focus_points: ['Light'], required_elements: ['Labels'], student_level_guidance: 'Simple', integration_hint: null },
            },
          ],
          secondary_methods: [],
          excluded_methods: [],
        },
      },
    },
    {
      aiCaller: async ({ inputBlocks }) => {
        capturedPrompt = inputBlocks.map((b) => (b.type === 'text' ? b.text : '')).join('\n');
        return JSON.stringify(makeMockExplanation(TEN_TOPICS[2], 'beginner', 'English'));
      },
    },
  );
  assert.ok(capturedPrompt.includes('Why do leaves look green?'));
  assert.ok(capturedPrompt.includes('diagram_engine'));
  assert.equal(qRes.student_question, 'Why do leaves look green?');
  check('Forwards Concept Analysis, Teaching Plan, and studentQuestion cleanly');

  // --- 4. Default student level falls back to beginner ---
  const defRes = await generateExplanation(
    { topicText: 'Water Cycle' },
    { aiCaller: async () => JSON.stringify(makeMockExplanation(TEN_TOPICS[4], 'beginner', 'English')) },
  );
  assert.equal(defRes.student_level, 'beginner');
  assert.equal(defRes.level_source, 'default_fallback');
  check('Defaults student_level to beginner when omitted');

  // --- 5. Retry recovery on broken JSON + double invalid returns 502 ---
  let tries = 0;
  const recovered = await generateExplanation(
    { topicText: 'Photosynthesis' },
    {
      aiCaller: async () => {
        tries++;
        if (tries === 1) return '{broken json';
        return '```json\n' + JSON.stringify(makeMockExplanation(TEN_TOPICS[2], 'beginner', 'English')) + '\n```';
      },
    },
  );
  assert.equal(tries, 2);
  assert.equal(recovered.generation_mode, 'ai');
  check('Automatic recovery retry parses fenced JSON on retry');

  await assert.rejects(
    () => generateExplanation({ topicText: 'X' }, { aiCaller: async () => 'nope', maxRetries: 1 }),
    (err: unknown) => (err as { status?: number }).status === 502,
  );
  check('Persistent invalid AI output returns HTTP 502');

  // --- 6. Input validation + honest offline fallback ---
  await assert.rejects(
    () => generateExplanation({}),
    (err: unknown) => (err as { status?: number }).status === 400,
  );
  await assert.rejects(
    () => generateExplanation({ topicText: 'a'.repeat(20_001) }),
    (err: unknown) => (err as { status?: number }).status === 400,
  );
  const offline = await generateExplanation(
    {
      topicText: 'Photosynthesis',
      concept: {
        identification: {
          subject: 'Biology',
          topic: 'Photosynthesis',
          subtopic: null,
          subtopics: ['Light reaction'],
          concept_categories: ['scientific'],
          academic_level: 'Class 9–10',
          difficulty: 'beginner',
          terminology: [{ term: 'Chlorophyll', definition: 'Green pigment absorbing sunlight.' }],
        },
      },
      allowOfflineFallback: true,
    },
    { forceOfflineFallback: true },
  );
  assert.equal(offline.generation_mode, 'offline_fallback');
  assert.equal(offline.explanation.key_terms.length, 1);
  assert.equal(offline.knowledge_check.length, 0);
  assert.ok(offline.warnings[0].includes('without fabricating'));
  check('Rejects empty/long input (400) and offline fallback never fabricates');

  // --- 7. Live HTTP endpoint tests + regressions ---
  const proc = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts', '--prod'], {
    env: {
      ...process.env,
      PORT: '3089',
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
    const health = await (await fetch('http://localhost:3089/api/health')).json();
    assert.ok(health.endpoints.includes('/api/explanation/generate'));
    check('HTTP GET /api/health advertises /api/explanation/generate');

    const empty = await fetch('http://localhost:3089/api/explanation/generate', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    });
    assert.equal(empty.status, 400);

    const noKey = await fetch('http://localhost:3089/api/explanation/generate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topicText: 'Photosynthesis' }),
    });
    assert.equal(noKey.status, 503);

    const off = await fetch('http://localhost:3089/api/explanation/generate', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topicText: 'Photosynthesis', allowOfflineFallback: true }),
    });
    assert.equal(off.status, 200);
    const offJson = await off.json();
    assert.equal(offJson.generation_mode, 'offline_fallback');
    check('HTTP POST /api/explanation/generate handles 400, 503, and 200 fallback');

    // Verify existing endpoints unaffected
    assert.equal((await fetch('http://localhost:3089/api/concept/analyze', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400);
    assert.equal((await fetch('http://localhost:3089/api/teaching/select', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400);
    assert.equal((await fetch('http://localhost:3089/api/generate-simulator', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status, 400);
    check('Existing endpoints (/concept/analyze, /teaching/select, /generate-simulator) intact');
  } finally {
    proc.kill();
  }

  console.log(`\nALL ${passed} EXPLANATION ENGINE CHECKS PASSED.`);
}

run().catch((err) => {
  console.error('EXPLANATION TEST FAILED:', err);
  process.exit(1);
});
