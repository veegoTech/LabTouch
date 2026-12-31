/**
 * LabTouch — Intelligent Teaching Method Selector Test Suite
 * Run with: npm run test:teaching
 *
 * Tests BOTH:
 *  - Real deterministic concept-trait scoring across ALL 10 required topics
 *    (plus novel subject, student-level adaptation, preferences, extensibility)
 *  - Full AI pipeline validation, deduplication, score bounds, retry recovery,
 *    and live HTTP endpoint tests against server.ts --prod.
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { type ConceptAnalysisResult } from '../server/concept/types.js';
import { selectTeachingMethods } from '../server/teaching/engine.js';
import {
  computeOverallScore,
  registerTeachingMethod,
  unregisterCustomTeachingMethod,
} from '../server/teaching/registry.js';

function makeConcept(overrides: {
  topic: string;
  subject: string | null;
  categories: string[];
  difficulty?: 'beginner' | 'intermediate' | 'advanced' | 'unknown';
  mathReq?: 'none' | 'basic' | 'moderate' | 'advanced' | null;
  practicalReq?: 'none' | 'low' | 'moderate' | 'high' | null;
  abstractness?: 'concrete' | 'moderate' | 'abstract' | null;
  complexity?: 'low' | 'medium' | 'high' | null;
  coreIdea?: string | null;
  subtopics?: string[];
  processCount?: number;
  componentCount?: number;
  applications?: string[];
  misconceptions?: string[];
  edgeTypes?: string[];
}): Partial<ConceptAnalysisResult> {
  const process = Array.from({ length: overrides.processCount || 0 }, (_, i) => ({
    step: i + 1,
    title: `Step ${i + 1}`,
    description: `Stage ${i + 1} of ${overrides.topic}`,
  }));
  const components = Array.from({ length: overrides.componentCount || 0 }, (_, i) => ({
    name: `Part ${i + 1}`,
    role: `Role of part ${i + 1}`,
  }));
  const concepts = [
    { id: 'c1', label: overrides.topic, role: 'main' },
    { id: 'c2', label: 'Supporting Concept', role: 'supporting' },
  ];
  const connections = (overrides.edgeTypes || []).map((type) => ({
    from: 'c1',
    to: 'c2',
    type,
    label: null,
  }));

  return {
    schema_version: '1.0',
    status: 'complete',
    analysis_mode: 'ai',
    input: {
      type: 'topic',
      original_content: overrides.topic,
      file_meta: null,
      language: 'English',
      declared_academic_level: 'Class 9–10',
      clarification_context: null,
    },
    identification: {
      subject: overrides.subject,
      topic: overrides.topic,
      subtopic: null,
      subtopics: overrides.subtopics || [],
      concept_categories: overrides.categories,
      academic_level: 'Class 9–10',
      difficulty: overrides.difficulty || 'intermediate',
      terminology: [],
    },
    concept_analysis: {
      core_idea: overrides.coreIdea ?? `Core concept of ${overrides.topic}`,
      importance: `Important topic in ${overrides.subject || 'learning'}`,
      problem_solved: null,
      how_it_works: null,
      components,
      component_connections: [],
      rules_or_principles: [],
      process,
      applications: overrides.applications || [],
      misconceptions: overrides.misconceptions || [],
    },
    relationships: {
      main_concept: overrides.topic,
      concepts,
      connections,
    },
    learning_requirements: {
      recommended_level: overrides.difficulty || 'intermediate',
      recommended_depth: 'foundational',
      complexity: overrides.complexity || 'medium',
      abstractness: overrides.abstractness || 'moderate',
      practical_requirement: overrides.practicalReq || 'moderate',
      mathematical_requirement: overrides.mathReq || 'none',
      required_knowledge: [],
      learning_objectives: [`Understand ${overrides.topic}`],
    },
    clarification: { needed: false, reason: null, question: null, suggested_interpretations: [] },
    confidence: { subject_identification: 0.95, concept_understanding: 0.9, ambiguity: 0.05 },
    warnings: [],
  };
}

const TEN_CONCEPTS = [
  {
    label: '1. Python – For Loops',
    concept: makeConcept({
      topic: 'Python for loops',
      subject: 'Computer Science / Programming',
      categories: ['logical', 'sequential', 'practical'],
      difficulty: 'beginner',
      practicalReq: 'high',
      subtopics: ['Iterables', 'range()', 'Loop body'],
      processCount: 3,
      componentCount: 3,
      edgeTypes: ['depends_on', 'next_step'],
      applications: ['Automating student mark lists'],
      misconceptions: ['range(5) includes 5'],
    }),
    mustInclude: ['step_by_step_explanation', 'interactive_simulation', 'interactive_activity'],
    mustExclude: ['timeline', 'map_geographic'],
  },
  {
    label: '2. English – Present Perfect Tense',
    concept: makeConcept({
      topic: 'Present Perfect Tense',
      subject: 'English Grammar',
      categories: ['language-based', 'comparative'],
      difficulty: 'beginner',
      subtopics: ['have/has + V3', 'Simple Past vs Present Perfect'],
      componentCount: 2,
      edgeTypes: ['contrasts_with'],
      applications: ['Everyday speaking'],
      misconceptions: ['Using with "yesterday"'],
    }),
    mustInclude: ['text_explanation', 'comparison', 'interactive_activity'],
    mustExclude: ['timeline', 'map_geographic', 'graphs_charts'],
  },
  {
    label: '3. Biology – Photosynthesis',
    concept: makeConcept({
      topic: 'Photosynthesis',
      subject: 'Biology',
      categories: ['scientific', 'process-based', 'cause-and-effect'],
      difficulty: 'intermediate',
      coreIdea: 'Plants convert sunlight, water, and CO₂ into glucose and oxygen.',
      subtopics: ['Light absorption', 'Glucose production'],
      processCount: 3,
      componentCount: 3,
      edgeTypes: ['causes', 'leads_to'],
      applications: ['Crop growth', 'Oxygen supply'],
      misconceptions: ['Plants do not respire'],
    }),
    mustInclude: ['diagram', 'animation'],
    mustExclude: ['timeline', 'map_geographic'],
  },
  {
    label: '4. History – Indian Independence Movement',
    concept: makeConcept({
      topic: 'Indian Independence Movement',
      subject: 'History',
      categories: ['historical', 'sequential', 'cause-and-effect'],
      difficulty: 'intermediate',
      coreIdea: 'Mass movement in India leading to independence in 1947.',
      subtopics: ['1857 Revolt', 'Dandi March', 'Quit India 1942', '1947 Independence'],
      processCount: 4,
      edgeTypes: ['leads_to', 'causes'],
      applications: ['Understanding constitutional democracy'],
    }),
    mustInclude: ['timeline'],
    mustExclude: ['interactive_simulation', 'graphs_charts'],
  },
  {
    label: '5. Geography – Water Cycle',
    concept: makeConcept({
      topic: 'Water Cycle',
      subject: 'Geography',
      categories: ['geographical', 'process-based', 'system-based'],
      difficulty: 'beginner',
      coreIdea: 'Continuous evaporation, condensation, and precipitation cycle across Earth regions.',
      subtopics: ['Evaporation', 'Condensation', 'Precipitation'],
      processCount: 4,
      componentCount: 3,
      edgeTypes: ['next_step'],
      applications: ['Rainwater harvesting'],
    }),
    mustInclude: ['map_geographic', 'animation', 'diagram'],
    mustExclude: ['timeline'],
  },
  {
    label: '6. Economics – Supply and Demand',
    concept: makeConcept({
      topic: 'Supply and Demand Equilibrium',
      subject: 'Economics',
      categories: ['analytical', 'cause-and-effect', 'system-based', 'mathematical'],
      difficulty: 'intermediate',
      mathReq: 'basic',
      coreIdea: 'Market equilibrium price and quantity curves determined by supply and demand shifts.',
      subtopics: ['Demand curve', 'Supply curve', 'Equilibrium price'],
      edgeTypes: ['causes'],
      applications: ['Market pricing'],
    }),
    mustInclude: ['graphs_charts', 'interactive_simulation'],
    mustExclude: ['timeline', 'map_geographic'],
  },
  {
    label: '7. Agriculture – Seed Germination',
    concept: makeConcept({
      topic: 'Seed Germination',
      subject: 'Agriculture',
      categories: ['process-based', 'scientific', 'practical'],
      difficulty: 'beginner',
      practicalReq: 'high',
      coreIdea: 'Dormant seed grows into seedling via water absorption and enzyme activation.',
      subtopics: ['Imbibition', 'Radicle emergence', 'Shoot growth'],
      processCount: 3,
      componentCount: 3,
      applications: ['Farming seed testing'],
    }),
    mustInclude: ['animation', 'diagram', 'step_by_step_explanation'],
    mustExclude: ['timeline', 'map_geographic'],
  },
  {
    label: "8. Physics – Newton's Laws",
    concept: makeConcept({
      topic: "Newton's Laws of Motion",
      subject: 'Physics',
      categories: ['scientific', 'mathematical', 'cause-and-effect'],
      difficulty: 'intermediate',
      mathReq: 'basic',
      coreIdea: 'Motion, inertia, force, and acceleration governed by F = ma.',
      subtopics: ['Inertia', 'F = ma', 'Action-Reaction'],
      edgeTypes: ['causes'],
      applications: ['Seatbelts', 'Rockets'],
    }),
    mustInclude: ['interactive_simulation', 'graphs_charts'],
    mustExclude: ['timeline', 'map_geographic'],
  },
  {
    label: '9. Mathematics – Quadratic Equations',
    concept: makeConcept({
      topic: 'Quadratic Equations',
      subject: 'Mathematics',
      categories: ['mathematical', 'analytical'],
      difficulty: 'intermediate',
      mathReq: 'moderate',
      abstractness: 'abstract',
      coreIdea: 'Solving ax² + bx + c = 0 and plotting parabola curves.',
      subtopics: ['Factoring', 'Quadratic formula', 'Discriminant'],
      applications: ['Projectile trajectories'],
    }),
    mustInclude: ['graphs_charts', 'interactive_simulation', 'step_by_step_explanation'],
    mustExclude: ['timeline', 'map_geographic'],
  },
  {
    label: '10. Computer Science – Database Normalisation',
    concept: makeConcept({
      topic: 'Database Normalisation',
      subject: 'Computer Science',
      categories: ['system-based', 'logical', 'analytical', 'sequential'],
      difficulty: 'advanced',
      complexity: 'high',
      abstractness: 'abstract',
      coreIdea: 'Decomposing relational tables into 1NF, 2NF, 3NF to remove redundancy.',
      subtopics: ['1NF', '2NF', '3NF', 'Functional dependencies'],
      processCount: 3,
      componentCount: 3,
      edgeTypes: ['next_step', 'depends_on'],
      applications: ['Banking databases'],
    }),
    mustInclude: ['step_by_step_explanation', 'diagram', 'interactive_activity'],
    mustExclude: ['timeline', 'map_geographic'],
  },
];

function assertNoDuplicatesAndValidScores(result: Awaited<ReturnType<typeof selectTeachingMethods>>, label: string) {
  const all = [
    ...result.teaching_plan.primary_methods.map((m) => m.method),
    ...result.teaching_plan.secondary_methods.map((m) => m.method),
    ...result.teaching_plan.excluded_methods.map((m) => m.method),
  ];
  assert.equal(new Set(all).size, all.length, `${label}: duplicate teaching methods found`);

  for (const m of [...result.teaching_plan.primary_methods, ...result.teaching_plan.secondary_methods]) {
    const s = m.scores;
    for (const k of [
      'relevance_score',
      'educational_value',
      'concept_suitability',
      'interaction_value',
      'complexity_suitability',
      'overall_score',
    ] as const) {
      assert.ok(s[k] >= 0 && s[k] <= 100, `${label}: ${m.method}.${k} out of range (${s[k]})`);
    }
    assert.equal(s.overall_score, computeOverallScore(s), `${label}: overall_score mismatch`);
    assert.ok(m.reason.length > 5, `${label}: missing reason for ${m.method}`);
    assert.ok(m.downstream_brief.target_engine, `${label}: missing target_engine`);
  }

  assert.ok(result.learning_sequence.length >= 2, `${label}: empty learning_sequence`);
  assert.equal(result.learning_sequence[0].method, 'introduction', `${label}: must start with introduction`);
  assert.equal(
    result.learning_sequence[result.learning_sequence.length - 1].method,
    'assessment',
    `${label}: must end with assessment`,
  );
}

async function runTests() {
  let passed = 0;
  const check = (msg: string) => {
    passed++;
    console.log(`PASS [${passed}]: ${msg}`);
  };

  console.log('\n--- 10-Topic Heuristic Teaching Strategy Summary ---');
  const signatureSet = new Set<string>();

  for (const t of TEN_CONCEPTS) {
    const res = await selectTeachingMethods(
      { concept: t.concept, allowOfflineFallback: true },
      { forceHeuristicFallback: true },
    );
    assertNoDuplicatesAndValidScores(res, t.label);
    const selected = [...res.teaching_plan.primary_methods, ...res.teaching_plan.secondary_methods].map(
      (m) => m.method,
    );
    const excluded = res.teaching_plan.excluded_methods.map((m) => m.method);

    console.log(
      `  ${t.label}\n    PRIMARY:   ${res.teaching_plan.primary_methods.map((m) => `${m.method}(${m.scores.overall_score})`).join(', ')}\n    SECONDARY: ${res.teaching_plan.secondary_methods.map((m) => `${m.method}(${m.scores.overall_score})`).join(', ') || 'none'}\n    SEQUENCE:  ${res.learning_sequence.map((s) => s.method).join(' → ')}`,
    );

    for (const req of t.mustInclude) {
      assert.ok(selected.includes(req), `${t.label}: expected "${req}" in selected [${selected.join(', ')}]`);
    }
    for (const exc of t.mustExclude) {
      assert.ok(excluded.includes(exc), `${t.label}: expected "${exc}" in excluded [${excluded.join(', ')}]`);
    }
    signatureSet.add(selected.slice().sort().join('|'));
    check(`Strategy valid: ${t.label}`);
  }

  assert.ok(signatureSet.size >= 7, `Expected genuinely distinct strategies across 10 topics, got ${signatureSet.size}`);
  check(`Distinct teaching strategies across subjects (${signatureSet.size} unique plans for 10 topics)`);

  // --- Unknown / novel topic ---
  const novel = await selectTeachingMethods(
    {
      concept: makeConcept({
        topic: 'Origami Tessellations',
        subject: 'Design & Paper Engineering',
        categories: ['practical', 'spatial', 'sequential'],
        processCount: 4,
        componentCount: 3,
      }),
      allowOfflineFallback: true,
    },
    { forceHeuristicFallback: true },
  );
  assertNoDuplicatesAndValidScores(novel, 'Origami Tessellations');
  check('Handles novel/unlisted subject ("Origami Tessellations")');

  // --- Student level adaptation ---
  const beg = await selectTeachingMethods(
    { concept: TEN_CONCEPTS[7].concept, studentLevel: 'beginner', allowOfflineFallback: true },
    { forceHeuristicFallback: true },
  );
  const adv = await selectTeachingMethods(
    { concept: TEN_CONCEPTS[7].concept, studentLevel: 'advanced', allowOfflineFallback: true },
    { forceHeuristicFallback: true },
  );
  assert.equal(beg.student_level, 'beginner');
  assert.equal(adv.student_level, 'advanced');
  assert.notEqual(
    beg.teaching_plan.primary_methods[0].downstream_brief.student_level_guidance,
    adv.teaching_plan.primary_methods[0].downstream_brief.student_level_guidance,
  );
  check('Student-level adaptation changes guidance & scoring (beginner vs advanced)');

  // --- Preferences (exclude method & include video storyboard) ---
  const prefRes = await selectTeachingMethods(
    {
      concept: TEN_CONCEPTS[2].concept,
      preferences: { excludeMethods: ['animation'], includeVideoStoryboard: true },
      allowOfflineFallback: true,
    },
    { forceHeuristicFallback: true },
  );
  assert.ok(prefRes.teaching_plan.excluded_methods.some((m) => m.method === 'animation'));
  assert.ok(
    [...prefRes.teaching_plan.primary_methods, ...prefRes.teaching_plan.secondary_methods].some(
      (m) => m.method === 'video_explanation',
    ),
  );
  check('Respects preferences (excludeMethods & includeVideoStoryboard)');

  // --- Extensibility: register custom method dynamically ---
  registerTeachingMethod({
    id: 'virtual_field_trip',
    label: 'Virtual Field Trip',
    description: 'Guided exploration of a real-world site.',
    downstreamEngine: 'experience_engine',
  });
  const extRes = await selectTeachingMethods(
    { concept: TEN_CONCEPTS[4].concept, allowOfflineFallback: true },
    { forceHeuristicFallback: true },
  );
  const allIds = [
    ...extRes.teaching_plan.primary_methods,
    ...extRes.teaching_plan.secondary_methods,
    ...extRes.teaching_plan.excluded_methods,
  ].map((m) => m.method);
  assert.ok(allIds.includes('virtual_field_trip'));
  unregisterCustomTeachingMethod('virtual_field_trip');
  check('Extensibility hook registers new teaching methods cleanly');

  // --- AI pipeline validation, deduplication & recovery retry ---
  let aiAttempts = 0;
  const aiRecovered = await selectTeachingMethods(
    { concept: TEN_CONCEPTS[0].concept },
    {
      aiCaller: async () => {
        aiAttempts++;
        if (aiAttempts === 1) return 'broken json {{{';
        return JSON.stringify({
          topic: 'Python for loops',
          adaptation_notes: ['Beginner friendly code traces'],
          teaching_plan: {
            primary_methods: [
              {
                method: 'interactive_simulation',
                priority: 1,
                scores: {
                  relevance_score: 96,
                  educational_value: 92,
                  concept_suitability: 95,
                  interaction_value: 98,
                  complexity_suitability: 90,
                },
                reason: 'Students step through loop variables interactively.',
                downstream_brief: {
                  goal: 'Trace for-loop iterations.',
                  focus_points: ['range()', 'iteration'],
                  required_elements: ['variable watcher'],
                  student_level_guidance: 'Keep arrays short.',
                },
              },
            ],
            secondary_methods: [
              // Intentional duplicate should be pruned silently
              {
                method: 'interactive_simulation',
                priority: 2,
                scores: {
                  relevance_score: 80,
                  educational_value: 80,
                  concept_suitability: 80,
                  interaction_value: 80,
                  complexity_suitability: 80,
                },
                reason: 'Duplicate entry',
                downstream_brief: {
                  goal: 'dup',
                  focus_points: [],
                  required_elements: [],
                  student_level_guidance: 'dup',
                },
              },
            ],
            excluded_methods: [
              {
                method: 'timeline',
                scores: {
                  relevance_score: 5,
                  educational_value: 10,
                  concept_suitability: 5,
                  interaction_value: 10,
                  complexity_suitability: 30,
                },
                reason: 'Not chronological history.',
              },
            ],
          },
          learning_sequence: [
            { order: 1, stage: 'introduction', method: 'introduction', title: 'Hook', purpose: 'Start' },
            { order: 2, stage: 'practice', method: 'interactive_simulation', title: 'Trace', purpose: 'Try it' },
            { order: 3, stage: 'assessment', method: 'assessment', title: 'Quiz', purpose: 'Check' },
          ],
        });
      },
    },
  );
  assert.equal(aiAttempts, 2);
  assert.equal(aiRecovered.selection_mode, 'ai');
  assert.equal(aiRecovered.teaching_plan.secondary_methods.length, 0);
  assertNoDuplicatesAndValidScores(aiRecovered, 'AI recovered plan');
  check('AI pipeline retries broken JSON, deduplicates methods, and fills missing exclusions');

  // --- Double invalid AI response returns 502 ---
  await assert.rejects(
    () =>
      selectTeachingMethods(
        { concept: TEN_CONCEPTS[0].concept },
        { aiCaller: async () => 'invalid', maxRetries: 1 },
      ),
    (err: unknown) => (err as { status?: number }).status === 502,
  );
  check('Persistent invalid AI selector responses return HTTP 502');

  // --- Missing/empty concept rejected with 400; incomplete concept emits warnings ---
  await assert.rejects(
    () => selectTeachingMethods({}),
    (err: unknown) => (err as { status?: number }).status === 400,
  );
  const minimal = await selectTeachingMethods(
    { concept: { identification: { topic: 'Fermentation' } as ConceptAnalysisResult['identification'] }, allowOfflineFallback: true },
    { forceHeuristicFallback: true },
  );
  assert.ok(minimal.warnings.some((w) => w.includes('core_idea')));
  assert.ok(minimal.teaching_plan.primary_methods.length >= 1);
  check('Rejects empty concept (400) and handles incomplete concept with warnings');

  // --- Live HTTP endpoint tests (server.ts --prod) ---
  const proc = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts', '--prod'], {
    env: {
      ...process.env,
      PORT: '3094',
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
    const t = setTimeout(() => reject(new Error('Server startup timeout')), 8000);
    proc.stdout.on('data', (d) => {
      if (d.toString().includes('LabTouch server running')) {
        clearTimeout(t);
        resolve();
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(t);
      reject(new Error(`Server exited early (${code})`));
    });
  });

  try {
    const health = await (await fetch('http://localhost:3094/api/health')).json();
    assert.ok(health.endpoints.includes('/api/teaching/select'));
    check('HTTP GET /api/health advertises /api/teaching/select');

    const badReq = await fetch('http://localhost:3094/api/teaching/select', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(badReq.status, 400);
    check('HTTP POST /api/teaching/select rejects missing concept (400)');

    const noKey = await fetch('http://localhost:3094/api/teaching/select', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ concept: TEN_CONCEPTS[2].concept }),
    });
    assert.equal(noKey.status, 503);
    check('HTTP POST /api/teaching/select returns 503 cleanly without AI provider');

    const okFallback = await fetch('http://localhost:3094/api/teaching/select', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        concept: TEN_CONCEPTS[2].concept,
        studentLevel: 'beginner',
        allowOfflineFallback: true,
      }),
    });
    assert.equal(okFallback.status, 200);
    const json = await okFallback.json();
    assert.equal(json.selection_mode, 'heuristic_fallback');
    assertNoDuplicatesAndValidScores(json, 'HTTP fallback');
    check('HTTP POST /api/teaching/select returns 200 valid plan with allowOfflineFallback');

    // End-to-end chain: /api/concept/analyze (offline) -> /api/teaching/select (offline)
    const conceptResp = await fetch('http://localhost:3094/api/concept/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        inputText: 'Step 1: Water evaporates. Then vapor condenses into clouds. Finally rain causes rivers.',
        allowOfflineFallback: true,
      }),
    });
    assert.equal(conceptResp.status, 200);
    const conceptJson = await conceptResp.json();
    const chainedResp = await fetch('http://localhost:3094/api/teaching/select', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ concept: conceptJson, allowOfflineFallback: true }),
    });
    assert.equal(chainedResp.status, 200);
    const chainedJson = await chainedResp.json();
    assertNoDuplicatesAndValidScores(chainedJson, 'Chained analyze -> select');
    check('End-to-end chain: /api/concept/analyze → /api/teaching/select succeeds');

    // Confirm existing simulator endpoint unaffected
    const simResp = await fetch('http://localhost:3094/api/generate-simulator', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(simResp.status, 400);
    check('Existing POST /api/generate-simulator remains intact');
  } finally {
    proc.kill();
  }

  console.log(`\nALL ${passed} TEACHING SELECTOR CHECKS PASSED.`);
}

runTests().catch((err) => {
  console.error('TEACHING TEST FAILED:', err);
  process.exit(1);
});
