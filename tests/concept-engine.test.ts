/**
 * LabTouch — Universal AI Concept Understanding Engine Test Suite
 * Run with: npm run test:concept
 *
 * Clearly distinguishes:
 *  - Full pipeline tests with injected mock AI responses (validates prompt routing,
 *    JSON parsing, schema validation, relationship edge checks, retry recovery,
 *    clarification logic, and input handling — no API key required).
 *  - Real offline fallback tests (verifies zero fabricated subject facts).
 *  - Real HTTP endpoint tests against server.ts --prod.
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { analyzeConcept, detectInputType, type ConceptAiCaller } from '../server/concept/engine.js';

interface TopicFixture {
  label: string;
  inputText: string;
  gradeLevel?: string;
  mockResponse: Record<string, unknown>;
  expectCategories: string[];
}

function makeMockCaller(payload: unknown): ConceptAiCaller {
  return async () => (typeof payload === 'string' ? payload : JSON.stringify(payload));
}

function baseMock(overrides: Record<string, unknown>) {
  return {
    status: 'complete',
    identification: {
      subject: null,
      topic: null,
      subtopic: null,
      subtopics: [],
      concept_categories: [],
      academic_level: 'Class 9–10',
      difficulty: 'intermediate',
      terminology: [],
    },
    concept_analysis: {
      core_idea: null,
      importance: null,
      problem_solved: null,
      how_it_works: null,
      components: [],
      component_connections: [],
      rules_or_principles: [],
      process: [],
      applications: [],
      misconceptions: [],
    },
    relationships: { main_concept: null, concepts: [], connections: [] },
    learning_requirements: {
      recommended_level: 'beginner',
      recommended_depth: 'foundational',
      complexity: 'medium',
      abstractness: 'moderate',
      practical_requirement: 'moderate',
      mathematical_requirement: 'none',
      required_knowledge: [],
      learning_objectives: [],
    },
    clarification: {
      needed: false,
      reason: null,
      question: null,
      suggested_interpretations: [],
    },
    confidence: {
      subject_identification: 0.96,
      concept_understanding: 0.92,
      ambiguity: 0.05,
    },
    warnings: [],
    ...overrides,
  };
}

const TEN_TOPICS: TopicFixture[] = [
  {
    label: '1. Python – For loops',
    inputText: 'Python – For loops',
    expectCategories: ['logical', 'practical'],
    mockResponse: baseMock({
      identification: {
        subject: 'Computer Science / Programming',
        topic: 'Python for loops',
        subtopic: 'Iteration',
        subtopics: ['Iterables', 'range()', 'Loop body', 'Indentation'],
        concept_categories: ['logical', 'sequential', 'practical'],
        academic_level: 'Class 9–10',
        difficulty: 'beginner',
        terminology: [{ term: 'iterable', definition: 'An object whose elements can be looped over one by one.' }],
      },
      concept_analysis: {
        core_idea: 'Repeats a block of code once for each item in a sequence or iterable.',
        importance: 'Eliminates repetitive manual code and enables processing collections.',
        problem_solved: 'Automating repeated operations across lists, strings, or ranges.',
        how_it_works: 'Assigns each element in turn to a loop variable and runs the indented body.',
        components: [
          { name: 'Loop variable', role: 'Holds the current item' },
          { name: 'Iterable', role: 'Supplies items sequentially' },
          { name: 'Loop body', role: 'Code executed per iteration' },
        ],
        component_connections: ['Iterable yields values to loop variable', 'Loop body reads loop variable'],
        rules_or_principles: ['range(n) produces 0 to n-1', 'Body must be indented consistently'],
        process: [
          { step: 1, title: 'Fetch next item', description: 'Retrieve the next element from the iterable.' },
          { step: 2, title: 'Execute body', description: 'Run indented statements with that element.' },
        ],
        applications: ['Processing student marks', 'Reading file lines'],
        misconceptions: ['range(5) includes 5'],
      },
      relationships: {
        main_concept: 'Python for loops',
        concepts: [
          { id: 'c1', label: 'for loop', role: 'main' },
          { id: 'c2', label: 'iterable', role: 'prerequisite' },
          { id: 'c3', label: 'range()', role: 'supporting' },
        ],
        connections: [
          { from: 'c1', to: 'c2', type: 'depends_on', label: 'iterates over' },
          { from: 'c3', to: 'c2', type: 'subclass_of', label: 'produces sequence' },
        ],
      },
    }),
  },
  {
    label: '2. English – Present Perfect Tense',
    inputText: 'English – Present Perfect Tense',
    expectCategories: ['language-based'],
    mockResponse: baseMock({
      identification: {
        subject: 'English Grammar',
        topic: 'Present Perfect Tense',
        subtopic: 'Verb Tenses',
        subtopics: ['has/have + past participle', 'Past action with present relevance'],
        concept_categories: ['language-based', 'comparative'],
        academic_level: 'Class 6–8',
        difficulty: 'beginner',
        terminology: [{ term: 'past participle', definition: 'Third verb form (e.g., eaten, gone, seen).' }],
      },
      concept_analysis: {
        core_idea: 'Links a completed or ongoing past action to the present moment using have/has + past participle.',
        importance: 'Expresses life experiences, recent results, and unfinished time periods.',
        problem_solved: 'Distinguishes present-relevant past events from finished past times.',
        how_it_works: 'Combines subject + have/has + V3 (past participle).',
        components: [
          { name: 'have / has', role: 'Auxiliary verb matching subject' },
          { name: 'Past participle (V3)', role: 'Main verb form' },
        ],
        component_connections: ['Subject determines have vs has'],
        rules_or_principles: ['Use "has" with he/she/it', 'Avoid specific finished time words like "yesterday"'],
        process: [],
        applications: ['Writing resumes and news updates', 'Everyday conversation'],
        misconceptions: ['Using "have seen yesterday" instead of simple past'],
      },
      relationships: {
        main_concept: 'Present Perfect Tense',
        concepts: [
          { id: 'c1', label: 'Present Perfect', role: 'main' },
          { id: 'c2', label: 'Simple Past', role: 'supporting' },
        ],
        connections: [{ from: 'c1', to: 'c2', type: 'contrasts_with', label: 'unspecified vs specific past time' }],
      },
    }),
  },
  {
    label: '3. Biology – Photosynthesis',
    inputText: 'Biology – Photosynthesis',
    expectCategories: ['scientific', 'process-based'],
    mockResponse: baseMock({
      identification: {
        subject: 'Biology',
        topic: 'Photosynthesis',
        subtopic: 'Plant Nutrition',
        subtopics: ['Light absorption', 'Glucose production', 'Oxygen release'],
        concept_categories: ['scientific', 'process-based', 'cause-and-effect'],
        academic_level: 'Class 9–10',
        difficulty: 'intermediate',
        terminology: [{ term: 'chlorophyll', definition: 'Green pigment in chloroplasts that absorbs light.' }],
      },
      concept_analysis: {
        core_idea: 'Plants convert light energy, water, and carbon dioxide into glucose and oxygen.',
        importance: 'Forms the basis of most food chains and supplies atmospheric oxygen.',
        problem_solved: 'How autotrophs make their own chemical food energy.',
        how_it_works: 'Chlorophyll captures sunlight to drive chemical synthesis inside chloroplasts.',
        components: [
          { name: 'Chloroplast', role: 'Site of photosynthesis' },
          { name: 'Stomata', role: 'Gas exchange pores' },
        ],
        component_connections: ['Sunlight powers water + CO₂ conversion in chloroplasts'],
        rules_or_principles: ['6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂'],
        process: [
          { step: 1, title: 'Light absorption', description: 'Chlorophyll traps sunlight.' },
          { step: 2, title: 'Sugar synthesis', description: 'CO₂ is converted into glucose.' },
        ],
        applications: ['Agriculture yield optimization', 'Carbon cycle balance'],
        misconceptions: ['Plants do not respire when photosynthesizing'],
      },
      relationships: {
        main_concept: 'Photosynthesis',
        concepts: [
          { id: 'c1', label: 'Photosynthesis', role: 'main' },
          { id: 'c2', label: 'Sunlight', role: 'prerequisite' },
          { id: 'c3', label: 'Glucose', role: 'application' },
        ],
        connections: [
          { from: 'c2', to: 'c1', type: 'supports', label: 'provides energy' },
          { from: 'c1', to: 'c3', type: 'leads_to', label: 'produces' },
        ],
      },
    }),
  },
  {
    label: '4. History – Indian Independence Movement',
    inputText: 'History – Indian Independence Movement',
    expectCategories: ['historical', 'sequential'],
    mockResponse: baseMock({
      identification: {
        subject: 'History',
        topic: 'Indian Independence Movement',
        subtopic: 'Modern Indian History',
        subtopics: ['1857 Revolt', 'Non-Cooperation', 'Salt March', 'Quit India', '1947 Independence'],
        concept_categories: ['historical', 'sequential', 'cause-and-effect'],
        academic_level: 'Class 9–10',
        difficulty: 'intermediate',
        terminology: [{ term: 'Satyagraha', definition: 'Non-violent civil resistance championed by Gandhi.' }],
      },
      concept_analysis: {
        core_idea: 'The decades-long political and mass movement that ended British colonial rule in India in 1947.',
        importance: 'Shaped modern India’s democratic constitution and civic identity.',
        problem_solved: 'Overcoming colonial rule through organized resistance and negotiation.',
        how_it_works: 'Evolved from localized revolts into nationwide mass movements.',
        components: [],
        component_connections: [],
        rules_or_principles: [],
        process: [
          { step: 1, title: '1857 Revolt', description: 'First major uprising against East India Company rule.' },
          { step: 2, title: '1947 Independence', description: 'End of British rule on 15 August 1947.' },
        ],
        applications: ['Understanding constitutional democracy and civic rights'],
        misconceptions: ['Independence resulted from a single event rather than decades of effort'],
      },
      relationships: {
        main_concept: 'Indian Independence Movement',
        concepts: [
          { id: 'c1', label: '1857 Revolt', role: 'supporting' },
          { id: 'c2', label: 'Mass Movements', role: 'main' },
          { id: 'c3', label: '1947 Independence', role: 'application' },
        ],
        connections: [
          { from: 'c1', to: 'c2', type: 'leads_to', label: 'sparked awareness' },
          { from: 'c2', to: 'c3', type: 'causes', label: 'culminated in' },
        ],
      },
    }),
  },
  {
    label: '5. Geography – Water Cycle',
    inputText: 'Geography – Water Cycle',
    expectCategories: ['geographical', 'process-based'],
    mockResponse: baseMock({
      identification: {
        subject: 'Geography',
        topic: 'Water Cycle',
        subtopic: 'Hydrology',
        subtopics: ['Evaporation', 'Condensation', 'Precipitation', 'Collection'],
        concept_categories: ['geographical', 'process-based', 'system-based'],
        academic_level: 'Class 6–8',
        difficulty: 'beginner',
        terminology: [{ term: 'transpiration', definition: 'Water vapor released by plants.' }],
      },
      concept_analysis: {
        core_idea: 'Continuous movement of water between Earth’s surface, atmosphere, and land driven by solar energy and gravity.',
        importance: 'Replenishes freshwater ecosystems and drives weather patterns.',
        problem_solved: null,
        how_it_works: 'Heat evaporates water, cooling forms clouds, and gravity pulls precipitation back down.',
        components: [],
        component_connections: [],
        rules_or_principles: ['Conservation of water mass in the Earth system'],
        process: [
          { step: 1, title: 'Evaporation', description: 'Surface water becomes vapor.' },
          { step: 2, title: 'Condensation', description: 'Vapor cools into clouds.' },
          { step: 3, title: 'Precipitation', description: 'Rain or snow falls.' },
        ],
        applications: ['Weather forecasting', 'Rainwater harvesting'],
        misconceptions: ['New water is created every time it rains'],
      },
      relationships: {
        main_concept: 'Water Cycle',
        concepts: [
          { id: 'c1', label: 'Evaporation', role: 'supporting' },
          { id: 'c2', label: 'Condensation', role: 'supporting' },
          { id: 'c3', label: 'Precipitation', role: 'supporting' },
        ],
        connections: [
          { from: 'c1', to: 'c2', type: 'next_step', label: 'vapor cools' },
          { from: 'c2', to: 'c3', type: 'next_step', label: 'droplets fall' },
        ],
      },
    }),
  },
  {
    label: '6. Economics – Supply and Demand',
    inputText: 'Economics – Supply and Demand',
    expectCategories: ['analytical', 'cause-and-effect'],
    mockResponse: baseMock({
      identification: {
        subject: 'Economics',
        topic: 'Supply and Demand',
        subtopic: 'Market Equilibrium',
        subtopics: ['Demand curve', 'Supply curve', 'Equilibrium price'],
        concept_categories: ['analytical', 'cause-and-effect', 'system-based'],
        academic_level: 'Class 11–12',
        difficulty: 'intermediate',
        terminology: [{ term: 'equilibrium', definition: 'Price where quantity supplied equals quantity demanded.' }],
      },
      concept_analysis: {
        core_idea: 'Market price and quantity emerge from the interaction between buyers’ willingness to buy and sellers’ willingness to sell.',
        importance: 'Explains price changes, shortages, and surpluses.',
        problem_solved: 'Allocating scarce goods via price signals.',
        how_it_works: 'Shifts in demand or supply move the equilibrium intersection.',
        components: [],
        component_connections: [],
        rules_or_principles: ['Higher price lowers quantity demanded (ceteris paribus)'],
        process: [],
        applications: ['Agricultural pricing', 'Retail sales'],
        misconceptions: ['Confusing a movement along the curve with a shift of the curve'],
      },
      relationships: {
        main_concept: 'Market Equilibrium',
        concepts: [
          { id: 'c1', label: 'Demand', role: 'supporting' },
          { id: 'c2', label: 'Supply', role: 'supporting' },
          { id: 'c3', label: 'Price', role: 'main' },
        ],
        connections: [
          { from: 'c1', to: 'c3', type: 'causes', label: 'pushes price up when rising' },
          { from: 'c2', to: 'c3', type: 'causes', label: 'pushes price down when rising' },
        ],
      },
    }),
  },
  {
    label: '7. Agriculture – Seed Germination',
    inputText: 'Agriculture – Seed Germination',
    expectCategories: ['process-based', 'practical'],
    mockResponse: baseMock({
      identification: {
        subject: 'Agriculture',
        topic: 'Seed Germination',
        subtopic: 'Crop Propagation',
        subtopics: ['Water imbibition', 'Radicle emergence', 'Seedling growth'],
        concept_categories: ['process-based', 'scientific', 'practical'],
        academic_level: 'Class 6–8',
        difficulty: 'beginner',
        terminology: [{ term: 'radicle', definition: 'The embryonic root that emerges first.' }],
      },
      concept_analysis: {
        core_idea: 'Process by which a dormant seed activates and grows into a seedling given water, oxygen, and suitable temperature.',
        importance: 'Determines healthy crop establishment and yield.',
        problem_solved: 'Starting viable crops reliably from stored seeds.',
        how_it_works: 'Seed absorbs water, activates enzymes, breaks seed coat, and extends root then shoot.',
        components: [],
        component_connections: [],
        rules_or_principles: ['Requires moisture, oxygen, and appropriate warmth'],
        process: [
          { step: 1, title: 'Imbibition', description: 'Seed absorbs water and swells.' },
          { step: 2, title: 'Radicle emergence', description: 'First root pushes downward.' },
        ],
        applications: ['Kitchen gardening', 'Commercial farming seed testing'],
        misconceptions: ['All seeds require direct sunlight to start germinating'],
      },
      relationships: {
        main_concept: 'Seed Germination',
        concepts: [
          { id: 'c1', label: 'Water & Oxygen', role: 'prerequisite' },
          { id: 'c2', label: 'Seed Germination', role: 'main' },
        ],
        connections: [{ from: 'c1', to: 'c2', type: 'supports', label: 'triggers growth' }],
      },
    }),
  },
  {
    label: "8. Physics – Newton's Laws of Motion",
    inputText: "Physics – Newton's Laws of Motion",
    expectCategories: ['scientific', 'mathematical'],
    mockResponse: baseMock({
      identification: {
        subject: 'Physics',
        topic: "Newton's Laws of Motion",
        subtopic: 'Classical Mechanics',
        subtopics: ['Inertia', 'F = ma', 'Action–Reaction'],
        concept_categories: ['scientific', 'mathematical', 'cause-and-effect'],
        academic_level: 'Class 9–10',
        difficulty: 'intermediate',
        terminology: [{ term: 'inertia', definition: 'Resistance of an object to changes in its state of motion.' }],
      },
      concept_analysis: {
        core_idea: 'Three fundamental laws linking forces, mass, and acceleration.',
        importance: 'Predicts motion from bicycles to spacecraft.',
        problem_solved: 'Quantifying how forces change velocity.',
        how_it_works: 'Net force determines acceleration (a = F/m), while forces occur in equal opposite pairs.',
        components: [],
        component_connections: [],
        rules_or_principles: ['F_net = m × a'],
        process: [],
        applications: ['Car seatbelts', 'Rocket propulsion'],
        misconceptions: ['Action and reaction cancel on the same object'],
      },
      relationships: {
        main_concept: "Newton's Laws",
        concepts: [
          { id: 'c1', label: 'Net Force', role: 'supporting' },
          { id: 'c2', label: 'Acceleration', role: 'main' },
        ],
        connections: [{ from: 'c1', to: 'c2', type: 'causes', label: 'proportional to force' }],
      },
      learning_requirements: {
        recommended_level: 'intermediate',
        recommended_depth: 'detailed',
        complexity: 'medium',
        abstractness: 'moderate',
        practical_requirement: 'moderate',
        mathematical_requirement: 'basic',
        required_knowledge: ['Velocity', 'Basic algebra'],
        learning_objectives: ['Apply F = ma to solve force problems'],
      },
    }),
  },
  {
    label: '9. Mathematics – Quadratic Equations',
    inputText: 'Mathematics – Quadratic Equations',
    expectCategories: ['mathematical', 'analytical'],
    mockResponse: baseMock({
      identification: {
        subject: 'Mathematics',
        topic: 'Quadratic Equations',
        subtopic: 'Algebra',
        subtopics: ['Standard form', 'Factoring', 'Quadratic formula', 'Discriminant'],
        concept_categories: ['mathematical', 'analytical'],
        academic_level: 'Class 9–10',
        difficulty: 'intermediate',
        terminology: [{ term: 'discriminant', definition: 'b² − 4ac, indicating the number of real roots.' }],
      },
      concept_analysis: {
        core_idea: 'Second-degree polynomial equations of the form ax² + bx + c = 0 (a ≠ 0).',
        importance: 'Models parabolic paths, areas, and optimization problems.',
        problem_solved: 'Finding unknown values where squared terms appear.',
        how_it_works: 'Solved via factoring, completing the square, or the quadratic formula.',
        components: [],
        component_connections: [],
        rules_or_principles: ['x = (-b ± √(b² − 4ac)) / 2a'],
        process: [],
        applications: ['Projectile trajectories', 'Revenue optimization'],
        misconceptions: ['Forgetting the ± gives only one root'],
      },
      relationships: {
        main_concept: 'Quadratic Equations',
        concepts: [
          { id: 'c1', label: 'Discriminant', role: 'supporting' },
          { id: 'c2', label: 'Real Roots', role: 'main' },
        ],
        connections: [{ from: 'c1', to: 'c2', type: 'causes', label: 'determines count' }],
      },
      learning_requirements: {
        recommended_level: 'intermediate',
        recommended_depth: 'detailed',
        complexity: 'medium',
        abstractness: 'abstract',
        practical_requirement: 'low',
        mathematical_requirement: 'moderate',
        required_knowledge: ['Linear equations', 'Square roots'],
        learning_objectives: ['Compute and interpret roots using the discriminant'],
      },
    }),
  },
  {
    label: '10. Computer Science – Database Normalisation',
    inputText: 'Computer Science – Database Normalisation',
    expectCategories: ['system-based', 'logical'],
    mockResponse: baseMock({
      identification: {
        subject: 'Computer Science',
        topic: 'Database Normalisation',
        subtopic: 'Relational Schema Design',
        subtopics: ['1NF', '2NF', '3NF', 'Functional dependencies'],
        concept_categories: ['system-based', 'logical', 'analytical'],
        academic_level: 'Undergraduate / Advanced',
        difficulty: 'advanced',
        terminology: [{ term: 'redundancy', definition: 'Unnecessary duplication of data across rows.' }],
      },
      concept_analysis: {
        core_idea: 'Organizing relational tables systematically to reduce data redundancy and prevent update anomalies.',
        importance: 'Keeps databases accurate, consistent, and maintainable.',
        problem_solved: 'Eliminates insert, update, and delete anomalies.',
        how_it_works: 'Decomposes tables step-by-step according to normal forms (1NF → 2NF → 3NF).',
        components: [],
        component_connections: [],
        rules_or_principles: ['Every non-key attribute depends on the key, the whole key, and nothing but the key'],
        process: [
          { step: 1, title: '1NF', description: 'Ensure atomic cell values.' },
          { step: 2, title: '2NF', description: 'Remove partial dependencies.' },
          { step: 3, title: '3NF', description: 'Remove transitive dependencies.' },
        ],
        applications: ['Banking systems', 'School record databases'],
        misconceptions: ['Over-normalizing always improves read performance'],
      },
      relationships: {
        main_concept: 'Database Normalisation',
        concepts: [
          { id: 'c1', label: '1NF', role: 'supporting' },
          { id: 'c2', label: '2NF', role: 'supporting' },
          { id: 'c3', label: '3NF', role: 'main' },
        ],
        connections: [
          { from: 'c1', to: 'c2', type: 'next_step', label: 'remove partial dependencies' },
          { from: 'c2', to: 'c3', type: 'next_step', label: 'remove transitive dependencies' },
        ],
      },
    }),
  },
];

async function runTests() {
  let passed = 0;
  const check = (name: string) => {
    passed++;
    console.log(`PASS [${passed}]: ${name}`);
  };

  // --- 1. Test all 10 required topics through the full engine pipeline ---
  for (const fixture of TEN_TOPICS) {
    const res = await analyzeConcept(
      { inputText: fixture.inputText, outputLanguage: 'English' },
      { aiCaller: makeMockCaller(fixture.mockResponse) },
    );
    assert.equal(res.schema_version, '1.0');
    assert.equal(res.status, 'complete');
    assert.equal(res.analysis_mode, 'ai');
    assert.equal(res.input.original_content, fixture.inputText);
    assert.ok(res.identification.subject, `${fixture.label}: missing subject`);
    assert.ok(res.concept_analysis.core_idea, `${fixture.label}: missing core_idea`);
    for (const cat of fixture.expectCategories) {
      assert.ok(
        res.identification.concept_categories.includes(cat),
        `${fixture.label}: expected category "${cat}"`,
      );
    }
    // Every connection references valid node IDs
    const ids = new Set(res.relationships.concepts.map((c) => c.id));
    for (const edge of res.relationships.connections) {
      assert.ok(ids.has(edge.from) && ids.has(edge.to), `${fixture.label}: dangling edge`);
    }
    check(`Topic pipeline: ${fixture.label}`);
  }

  // --- 2. Unknown / newly introduced subject ---
  const novel = await analyzeConcept(
    { inputText: 'Astrobotany — Hydroponic Regolith Cultivation' },
    {
      aiCaller: makeMockCaller(
        baseMock({
          identification: {
            subject: 'Astrobotany',
            topic: 'Hydroponic Regolith Cultivation',
            subtopic: 'Space Agriculture',
            subtopics: ['Simulated Martian soil', 'Nutrient solutions'],
            concept_categories: ['scientific', 'experimental', 'interdisciplinary'],
            academic_level: 'Advanced',
            difficulty: 'advanced',
            terminology: [],
          },
          concept_analysis: {
            core_idea: 'Growing plants in off-world mineral regolith paired with nutrient-rich hydroponic systems.',
            importance: 'Supports sustainable food production for long-duration space missions.',
            problem_solved: null,
            how_it_works: null,
            components: [],
            component_connections: [],
            rules_or_principles: [],
            process: [],
            applications: ['Lunar habitats'],
            misconceptions: [],
          },
        }),
      ),
    },
  );
  assert.equal(novel.identification.subject, 'Astrobotany');
  assert.ok(novel.identification.concept_categories.includes('interdisciplinary'));
  assert.equal(novel.concept_analysis.problem_solved, null);
  check('Unknown/novel subject supported without closed subject list');

  // --- 3. Ambiguous topics + clarification round-trip ---
  const ambigLoops = await analyzeConcept(
    { inputText: 'Loops' },
    {
      aiCaller: makeMockCaller(
        baseMock({
          status: 'needs_clarification',
          identification: {
            subject: null,
            topic: 'Loops',
            subtopic: null,
            subtopics: [],
            concept_categories: [],
            academic_level: null,
            difficulty: 'unknown',
            terminology: [],
          },
          clarification: {
            needed: true,
            reason: 'Term appears in programming, physics, textiles, and mathematics.',
            question: 'Do you mean programming loops (like Python for/while loops) or another type of loop?',
            suggested_interpretations: ['Programming loops', 'Electrical circuit loops', 'Biological feedback loops'],
          },
          confidence: { subject_identification: 0.2, concept_understanding: 0.25, ambiguity: 0.9 },
        }),
      ),
    },
  );
  assert.equal(ambigLoops.status, 'needs_clarification');
  assert.equal(ambigLoops.clarification.needed, true);
  assert.ok(ambigLoops.clarification.suggested_interpretations.length >= 2);
  check('Ambiguous topic "Loops" triggers clarification question');

  const clarifiedLoops = await analyzeConcept(
    { inputText: 'Loops', clarificationAnswer: 'Python programming for loops' },
    {
      aiCaller: async ({ inputBlocks }) => {
        const textBlock = inputBlocks.find((b) => b.type === 'text');
        assert.ok(textBlock && textBlock.text.includes('Python programming for loops'));
        return JSON.stringify(TEN_TOPICS[0].mockResponse);
      },
    },
  );
  assert.equal(clarifiedLoops.status, 'complete');
  assert.equal(clarifiedLoops.input.clarification_context, 'Python programming for loops');
  check('Clarification context forwarded and resolves to complete analysis');

  // --- 4. Input type detection ---
  assert.equal(detectInputType('Photosynthesis', null), 'topic');
  assert.equal(detectInputType('Why do seasons change?', null), 'question');
  assert.equal(detectInputType('Line 1\nLine 2\nLine 3', null), 'notes');
  assert.equal(detectInputType('word '.repeat(40), null), 'paragraph');
  assert.equal(detectInputType('', 'pdf'), 'pdf');
  assert.equal(detectInputType('Explain this diagram', 'image'), 'hybrid');
  check('Input type detection across topic/question/notes/paragraph/pdf/hybrid');

  // --- 5. Uploaded material (PDF, PNG, TXT) + bad magic bytes ---
  const validPdfB64 = Buffer.from('%PDF-1.4\n%fake-valid-header').toString('base64');
  const pdfRes = await analyzeConcept(
    { file: { name: 'chapter.pdf', mimeType: 'application/pdf', dataBase64: validPdfB64 } },
    { aiCaller: makeMockCaller(TEN_TOPICS[2].mockResponse) },
  );
  assert.equal(pdfRes.input.type, 'pdf');
  assert.equal(pdfRes.input.file_meta?.name, 'chapter.pdf');
  check('Valid PDF upload processed securely');

  const validPngB64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]).toString('base64');
  const imgRes = await analyzeConcept(
    {
      inputText: 'Explain this diagram',
      file: { name: 'leaf.png', mimeType: 'image/png', dataBase64: validPngB64 },
    },
    { aiCaller: makeMockCaller(TEN_TOPICS[2].mockResponse) },
  );
  assert.equal(imgRes.input.type, 'hybrid');
  check('Valid PNG + text upload processed as hybrid');

  const notesB64 = Buffer.from('Light energy hits chlorophyll.\nWater splits.\nGlucose forms.').toString('base64');
  const notesRes = await analyzeConcept(
    { file: { name: 'bio.txt', mimeType: 'text/plain', dataBase64: notesB64 } },
    { aiCaller: makeMockCaller(TEN_TOPICS[2].mockResponse) },
  );
  assert.equal(notesRes.input.type, 'notes');
  assert.ok(notesRes.input.original_content?.includes('chlorophyll'));
  check('Uploaded TXT notes decoded and retained');

  // --- 6. Empty input & very long text & spoofed files ---
  await assert.rejects(() => analyzeConcept({ inputText: '   ' }), /Please enter a topic/);
  await assert.rejects(() => analyzeConcept({ inputText: 'a'.repeat(20_001) }), /too long/);
  await assert.rejects(
    () =>
      analyzeConcept({
        file: {
          name: 'spoof.pdf',
          mimeType: 'application/pdf',
          dataBase64: Buffer.from('not-a-pdf').toString('base64'),
        },
      }),
    /not a valid PDF/,
  );
  await assert.rejects(
    () =>
      analyzeConcept({
        file: {
          name: 'bad.exe',
          mimeType: 'application/octet-stream',
          dataBase64: Buffer.from('MZ12').toString('base64'),
        },
      }),
    /Unsupported file type/,
  );
  check('Rejects empty, overly long, spoofed PDF, and unsupported files');

  // --- 7. Invalid AI JSON recovery retry + double-failure 502 ---
  let attempts = 0;
  const recovered = await analyzeConcept(
    { inputText: 'Photosynthesis' },
    {
      aiCaller: async () => {
        attempts++;
        if (attempts === 1) return '{not valid json!!!';
        return '```json\n' + JSON.stringify(TEN_TOPICS[2].mockResponse) + '\n```';
      },
    },
  );
  assert.equal(attempts, 2);
  assert.equal(recovered.status, 'complete');
  check('Automatic recovery retry handles broken JSON and markdown fences');

  let schemaAttempts = 0;
  const schemaRecovered = await analyzeConcept(
    { inputText: 'Photosynthesis' },
    {
      aiCaller: async ({ inputBlocks }) => {
        schemaAttempts++;
        if (schemaAttempts === 1) return JSON.stringify({ status: 'complete' });
        const last = inputBlocks[inputBlocks.length - 1];
        assert.ok(last.type === 'text' && last.text.includes('validation errors'));
        return JSON.stringify(TEN_TOPICS[2].mockResponse);
      },
    },
  );
  assert.equal(schemaAttempts, 2);
  assert.equal(schemaRecovered.status, 'complete');
  check('Schema validation failure triggers guided retry');

  await assert.rejects(
    () =>
      analyzeConcept(
        { inputText: 'Photosynthesis' },
        { aiCaller: async () => 'still broken', maxRetries: 1 },
      ),
    (err: unknown) => (err as { status?: number }).status === 502,
  );
  check('Persistent invalid AI responses fail cleanly with HTTP 502');

  // --- 8. Edge pruning & confidence clamping ---
  const sanitized = await analyzeConcept(
    { inputText: 'Test graph hygiene' },
    {
      aiCaller: makeMockCaller(
        baseMock({
          identification: {
            subject: 'Logic',
            topic: 'Graph hygiene',
            subtopic: null,
            subtopics: ['A', 'a', 'B'],
            concept_categories: ['logical', 'LOGICAL'],
            academic_level: null,
            difficulty: 'beginner',
            terminology: [],
          },
          concept_analysis: {
            core_idea: 'Valid core idea.',
            importance: null,
            problem_solved: null,
            how_it_works: null,
            components: [],
            component_connections: [],
            rules_or_principles: [],
            process: [],
            applications: [],
            misconceptions: [],
          },
          relationships: {
            main_concept: 'Graph hygiene',
            concepts: [
              { id: 'c1', label: 'A', role: 'main' },
              { id: 'c2', label: 'B', role: 'supporting' },
            ],
            connections: [
              { from: 'c1', to: 'c2', type: 'leads_to', label: 'ok' },
              { from: 'c1', to: 'c1', type: 'leads_to', label: 'self-loop' },
              { from: 'c1', to: 'c999', type: 'leads_to', label: 'dangling' },
            ],
          },
          confidence: { subject_identification: 1.7, concept_understanding: -0.4, ambiguity: 0.2 },
        }),
      ),
    },
  );
  assert.equal(sanitized.relationships.connections.length, 1);
  assert.deepEqual(sanitized.identification.subtopics, ['A', 'B']);
  assert.deepEqual(sanitized.identification.concept_categories, ['logical']);
  assert.equal(sanitized.confidence.subject_identification, 1);
  assert.equal(sanitized.confidence.concept_understanding, 0);
  check('Dangling edges pruned, duplicates removed, confidence clamped to [0,1]');

  // --- 9. Honest offline fallback (zero fabricated subject facts) ---
  const offlineAmbig = await analyzeConcept(
    { inputText: 'Electricity', allowOfflineFallback: true },
    { forceOfflineFallback: true },
  );
  assert.equal(offlineAmbig.analysis_mode, 'offline_fallback');
  assert.equal(offlineAmbig.status, 'needs_clarification');
  assert.equal(offlineAmbig.identification.subject, null);
  assert.equal(offlineAmbig.concept_analysis.core_idea, null);
  assert.ok(offlineAmbig.clarification.question?.includes('Electricity'));
  check('Offline fallback flags broad term "Electricity" without fabricating facts');

  const offlineNotes = await analyzeConcept(
    {
      inputText: 'Step 1: Evaporation causes water vapor. Then condensation leads to clouds.',
      allowOfflineFallback: true,
    },
    { forceOfflineFallback: true },
  );
  assert.equal(offlineNotes.status, 'offline_limited');
  assert.ok(offlineNotes.identification.concept_categories.includes('process-based'));
  assert.ok(offlineNotes.identification.concept_categories.includes('cause-and-effect'));
  assert.equal(offlineNotes.identification.subject, null);
  check('Offline fallback detects structural categories without hardcoding subjects');

  // --- 10. Real HTTP endpoint tests against server.ts --prod ---
  const proc = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server.ts', '--prod'], {
    env: {
      ...process.env,
      PORT: '3097',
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
    const health = await (await fetch('http://localhost:3097/api/health')).json();
    assert.ok(Array.isArray(health.endpoints) && health.endpoints.includes('/api/concept/analyze'));
    check('HTTP GET /api/health advertises /api/concept/analyze');

    const emptyHttp = await fetch('http://localhost:3097/api/concept/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(emptyHttp.status, 400);
    check('HTTP POST /api/concept/analyze rejects empty body with 400');

    const noKeyHttp = await fetch('http://localhost:3097/api/concept/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ inputText: 'Photosynthesis' }),
    });
    assert.equal(noKeyHttp.status, 503);
    check('HTTP POST /api/concept/analyze returns 503 cleanly when GEMINI_API_KEY is unset');

    const offlineHttp = await fetch('http://localhost:3097/api/concept/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ inputText: 'Photosynthesis', allowOfflineFallback: true }),
    });
    assert.equal(offlineHttp.status, 200);
    const offlineJson = await offlineHttp.json();
    assert.equal(offlineJson.analysis_mode, 'offline_fallback');
    assert.equal(offlineJson.status, 'needs_clarification');
    check('HTTP POST /api/concept/analyze with allowOfflineFallback returns 200 structured JSON');

    // Confirm existing simulator endpoint still works cleanly (no regressions)
    const simHttp = await fetch('http://localhost:3097/api/generate-simulator', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(simHttp.status, 400);
    check('Existing POST /api/generate-simulator endpoint remains intact');
  } finally {
    proc.kill();
  }

  console.log(`\nALL ${passed} CONCEPT ENGINE CHECKS PASSED.`);
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
