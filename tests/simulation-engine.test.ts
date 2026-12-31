/**
 * LabTouch — Universal Interactive Simulation Engine Test Suite
 * Run with: npm run test:simulation
 *
 * Tests:
 * 1. All 10 required domain topics with REAL deterministic executor math assertions
 * 2. Unsuitable topic (simulation_necessary: false)
 * 3. Security formula rejection (eval, window, Math.*, __proto__, new Function, unknown var)
 * 4. Experiment presets, bounds clamping, snapshot save/clear, reset()
 * 5. Tamil label_i18n / title_i18n preservation
 * 6. Retry recovery, 502 on persistent bad JSON, offline fallback
 * 7. Isolated HTTP integration tests for /api/simulation/generate, /api/simulation/validate,
 *    /api/health, and regression checks on all prior API endpoints.
 */

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateSimulation } from '../server/simulation/engine.js';
import { validateSimulationResult } from '../server/simulation/validator.js';
import {
  buildBinarySearchTrace,
  buildForLoopTrace,
  createSimulationExecutor as createRawExecutor,
} from '../js/simulation/executor.js';

interface TypedState {
  values: Record<string, number>;
  outputs: Record<string, number>;
  rawScope: Record<string, number>;
  snapshots: Array<{ id: string; label: string; values: Record<string, number>; outputs: Record<string, number> }>;
}

interface TypedExecutor {
  getState(): TypedState;
  setVariable(id: string, val: number): TypedState;
  applyPreset(vals: Record<string, number>): TypedState;
  reset(): TypedState;
  evaluateCurve(ref: number | string, xMin: number, xMax: number, samples: number): Array<{ x: number; y: number }>;
  saveSnapshot(label?: string): unknown;
  getSnapshots(): unknown[];
  clearSnapshots(): void;
  getProgramTrace(): Record<string, unknown> | null;
}

const createSimulationExecutor = (spec: unknown): TypedExecutor =>
  createRawExecutor(spec) as unknown as TypedExecutor;

interface TestCase {
  name: string;
  run: () => Promise<void> | void;
}

const cases: TestCase[] = [];
const t = (name: string, run: () => Promise<void> | void) => cases.push({ name, run });

function closeTo(actual: number, expected: number, eps = 0.05, msg = '') {
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= eps,
    `${msg} expected ${expected} ± ${eps}, got ${actual}`,
  );
}

// Helper: wrap a declarative fixture into engine AI JSON response
async function runSpec(specObj: Record<string, unknown>, topicText: string, extra: Record<string, unknown> = {}) {
  return generateSimulation(
    { topicText, studentLevel: 'beginner', outputLanguage: 'English', ...extra },
    { aiCaller: async () => JSON.stringify(specObj), maxRetries: 0 },
  );
}

// 1. Physics – Ohm's Law
t('1. Physics – Ohm’s Law executor math', async () => {
  const res = await runSpec(
    {
      simulation_necessary: true,
      necessity_reason: 'Students adjust voltage and resistance to observe current and power.',
      topic: "Ohm's Law",
      subject: 'Physics',
      simulation: {
        id: 'sim_ohm',
        simulation_type: 'scientific',
        title: "Explore Ohm's Law",
        title_i18n: { en: "Explore Ohm's Law", ta: 'ஓம் விதியை ஆராய்க' },
        description: 'V = I × R circuit relationship.',
        variables: [
          { id: 'voltage', label: 'Voltage', label_i18n: { en: 'Voltage', ta: 'மின்னழுத்தம்' }, control: 'slider', unit: 'V', default: 10, min: 0, max: 24, step: 1 },
          { id: 'resistance', label: 'Resistance', label_i18n: { en: 'Resistance', ta: 'மின்தடை' }, control: 'slider', unit: 'Ω', default: 5, min: 1, max: 20, step: 1 },
        ],
        outputs: [
          { id: 'current', label: 'Current', label_i18n: { en: 'Current', ta: 'மின்னோட்டம்' }, unit: 'A', formula: 'voltage / resistance', precision: 2, min_display: 0, max_display: 24 },
          { id: 'power', label: 'Power', unit: 'W', formula: 'voltage * current', precision: 2, min_display: 0, max_display: 200 },
        ],
        visualization: { type: 'scientific', primary_output_id: 'current', secondary_output_id: 'power' },
        experiments: [
          { id: 'e1', title: 'Double Voltage', instruction: 'Set V=20, R=5', preset_values: { voltage: 20, resistance: 5 }, expected_insight: 'Current doubles to 4 A.' },
          { id: 'e2', title: 'Double Resistance', instruction: 'Set V=10, R=10', preset_values: { voltage: 10, resistance: 10 }, expected_insight: 'Current halves to 1 A.' },
        ],
        observation_questions: [{ question: 'If V doubles and R stays fixed, what happens to I?', answer: 'Current doubles.' }],
        model_limitations: ['Assumes ohmic resistor at constant temperature.'],
        learning_objectives: ['Calculate I = V/R.'],
        learning_takeaway: 'Current increases with voltage and decreases with resistance.',
      },
    },
    "Ohm's Law",
  );
  assert.equal(res.simulation?.title_i18n?.ta, 'ஓம் விதியை ஆராய்க');
  assert.equal(res.simulation?.variables[0].label_i18n?.ta, 'மின்னழுத்தம்');
  const exec = createSimulationExecutor(res.simulation);
  closeTo(exec.getState().outputs.current, 2, 0.01, 'default current');
  closeTo(exec.getState().outputs.power, 20, 0.01, 'default power');
  exec.saveSnapshot('Baseline');
  exec.applyPreset(res.simulation!.experiments[0].preset_values);
  closeTo(exec.getState().outputs.current, 4, 0.01, 'exp1 current');
  exec.saveSnapshot('Double V');
  assert.equal(exec.getSnapshots().length, 2);
  // Out-of-bounds clamping
  exec.setVariable('voltage', 999);
  assert.equal(exec.getState().values.voltage, 24);
  exec.reset();
  assert.equal(exec.getState().values.voltage, 10);
  closeTo(exec.getState().outputs.current, 2, 0.01, 'reset current');
  exec.clearSnapshots();
  assert.equal(exec.getSnapshots().length, 0);
});

// 2. Physics – Projectile Motion
t('2. Physics – Projectile Motion formulas & trajectory curve', async () => {
  const res = await runSpec(
    {
      simulation_necessary: true,
      necessity_reason: 'Varying launch speed and angle directly controls range and height.',
      topic: 'Projectile Motion',
      subject: 'Physics',
      simulation: {
        id: 'sim_proj',
        simulation_type: 'scientific',
        title: 'Projectile Motion Lab',
        description: 'Explore ideal launch trajectory without air drag.',
        variables: [
          { id: 'v0', label: 'Speed', control: 'slider', unit: 'm/s', default: 20, min: 5, max: 40, step: 1 },
          { id: 'angle', label: 'Angle', control: 'slider', unit: '°', default: 45, min: 10, max: 80, step: 1 },
          { id: 'g', label: 'Gravity', control: 'number', unit: 'm/s²', default: 9.8, min: 1.6, max: 20, step: 0.1 },
        ],
        outputs: [
          { id: 'rad', label: 'Angle (rad)', unit: 'rad', formula: 'angle * pi / 180', precision: 3 },
          { id: 'max_height', label: 'Max Height', unit: 'm', formula: '(v0 * sin(rad))^2 / (2 * g)', precision: 2 },
          { id: 'range', label: 'Range', unit: 'm', formula: '(v0^2 * sin(2 * rad)) / g', precision: 2 },
        ],
        visualization: {
          type: 'scientific',
          x_label: 'Distance (m)',
          y_label: 'Height (m)',
          x_min: 0,
          x_max: 50,
          y_min: 0,
          y_max: 30,
          curves: [{ id: 'traj', label: 'Path', formula_x: 'x * tan(rad) - (g * x^2) / (2 * (v0 * cos(rad))^2)' }],
        },
      },
    },
    'Projectile Motion',
  );
  const exec = createSimulationExecutor(res.simulation);
  closeTo(exec.getState().outputs.max_height, 10.2, 0.05, 'max height at 45°');
  closeTo(exec.getState().outputs.range, 40.82, 0.05, 'range at 45°');
  const pts = exec.evaluateCurve(0, 0, 40, 20);
  assert.ok(pts.length >= 15);
  closeTo(pts[0].y, 0, 0.05, 'launch height');
});

// 3. Biology – Photosynthesis
t('3. Biology – Photosynthesis rate simulation', async () => {
  const res = await runSpec(
    {
      simulation_necessary: true,
      necessity_reason: 'Limiting factors shape oxygen output.',
      topic: 'Photosynthesis',
      subject: 'Biology',
      simulation: {
        id: 'sim_photo',
        simulation_type: 'process',
        title: 'Photosynthesis Limiting Factors',
        description: 'Explore simplified light, CO2, and temperature effects.',
        variables: [
          { id: 'light', label: 'Light Intensity', control: 'slider', unit: '%', default: 70, min: 0, max: 100, step: 5 },
          { id: 'co2', label: 'CO2 Level', control: 'slider', unit: '%', default: 60, min: 0, max: 100, step: 5 },
          { id: 'temp', label: 'Temperature', control: 'slider', unit: '°C', default: 25, min: 0, max: 50, step: 1 },
        ],
        outputs: [
          { id: 'temp_factor', label: 'Temp Factor', unit: '', formula: 'clamp(1 - abs(temp - 25) / 25, 0, 1)', precision: 2 },
          { id: 'rate', label: 'Relative Rate', unit: '%', formula: 'min(light, co2) * temp_factor', precision: 1, min_display: 0, max_display: 100 },
        ],
        visualization: { type: 'process', primary_output_id: 'rate' },
      },
    },
    'Photosynthesis',
  );
  const exec = createSimulationExecutor(res.simulation);
  closeTo(exec.getState().outputs.rate, 60, 0.1, 'limiting factor is co2=60 at optimal temp');
  exec.setVariable('light', 0);
  closeTo(exec.getState().outputs.rate, 0, 0.1, 'no light -> 0 rate');
});

// 4. Mathematics – Quadratic Equations
t('4. Mathematics – Quadratic discriminant, roots, and parabola curve', async () => {
  const res = await runSpec(
    {
      simulation_necessary: true,
      necessity_reason: 'Adjusting a, b, c shows parabola shifts and roots.',
      topic: 'Quadratic Equations',
      subject: 'Mathematics',
      simulation: {
        id: 'sim_quad',
        simulation_type: 'math',
        title: 'Quadratic Explorer',
        description: 'Explore y = ax² + bx + c.',
        variables: [
          { id: 'a', label: 'a', control: 'slider', unit: '', default: 1, min: -5, max: 5, step: 0.5 },
          { id: 'b', label: 'b', control: 'slider', unit: '', default: -4, min: -10, max: 10, step: 1 },
          { id: 'c', label: 'c', control: 'slider', unit: '', default: 3, min: -10, max: 10, step: 1 },
        ],
        outputs: [
          { id: 'disc', label: 'Discriminant (Δ)', unit: '', formula: 'b^2 - 4 * a * c', precision: 2 },
          { id: 'root1', label: 'Root 1', unit: '', formula: 'disc >= 0 ? ((0 - b) - sqrt(disc)) / (2 * a) : 0', precision: 2 },
          { id: 'root2', label: 'Root 2', unit: '', formula: 'disc >= 0 ? ((0 - b) + sqrt(disc)) / (2 * a) : 0', precision: 2 },
        ],
        visualization: {
          type: 'math',
          x_min: -2,
          x_max: 6,
          curves: [{ id: 'parabola', label: 'y = ax²+bx+c', formula_x: 'a * x^2 + b * x + c' }],
        },
      },
    },
    'Quadratic Equations',
  );
  const exec = createSimulationExecutor(res.simulation);
  closeTo(exec.getState().outputs.disc, 4, 0.01, 'discriminant');
  closeTo(exec.getState().outputs.root1, 1, 0.01, 'root1');
  closeTo(exec.getState().outputs.root2, 3, 0.01, 'root2');
  const pts = exec.evaluateCurve(0, 1, 3, 10);
  closeTo(pts[0].y, 0, 0.01, 'f(1)=0');
  closeTo(pts[pts.length - 1].y, 0, 0.01, 'f(3)=0');
});

// 5. Mathematics – Probability
t('5. Mathematics – Probability independent trials', async () => {
  const res = await runSpec(
    {
      simulation_necessary: true,
      necessity_reason: 'Students see how probability changes with sample size.',
      topic: 'Probability',
      subject: 'Mathematics',
      simulation: {
        id: 'sim_prob',
        simulation_type: 'math',
        title: 'Probability Lab',
        description: 'Explore single-event and repeated-trial probability.',
        variables: [
          { id: 'fav', label: 'Favorable', control: 'slider', unit: '', default: 1, min: 0, max: 6, step: 1 },
          { id: 'total', label: 'Total Outcomes', control: 'slider', unit: '', default: 6, min: 1, max: 12, step: 1 },
          { id: 'trials', label: 'Trials', control: 'slider', unit: '', default: 2, min: 1, max: 5, step: 1 },
        ],
        outputs: [
          { id: 'p_single', label: 'Single P', unit: '', formula: 'clamp(fav / total, 0, 1)', precision: 3 },
          { id: 'p_all', label: 'All Trials P', unit: '', formula: 'pow(p_single, trials)', precision: 4 },
          { id: 'p_at_least_one', label: 'At Least Once %', unit: '%', formula: '(1 - pow(1 - p_single, trials)) * 100', precision: 2 },
        ],
        visualization: { type: 'graph' },
      },
    },
    'Probability',
  );
  const exec = createSimulationExecutor(res.simulation);
  closeTo(exec.getState().outputs.p_single, 0.167, 0.002);
  closeTo(exec.getState().outputs.p_all, 0.0278, 0.002);
  closeTo(exec.getState().outputs.p_at_least_one, 30.56, 0.1);
});

// 6. Programming – For Loop Execution
t('6. Programming – For Loop deterministic trace', async () => {
  const trace = buildForLoopTrace({ start: 1, stop: 5, step: 1 });
  assert.equal(trace.iterations, 4);
  assert.equal(trace.total, 10);
  assert.ok(trace.steps.length >= 6);
  const res = await runSpec(
    {
      simulation_necessary: true,
      necessity_reason: 'Students step through loop variables.',
      topic: 'Python For Loop',
      subject: 'Programming',
      simulation: {
        id: 'sim_loop',
        simulation_type: 'programming',
        title: 'For Loop Tracer',
        description: 'Trace range(start, stop, step).',
        variables: [
          { id: 'start', label: 'Start', control: 'number', unit: '', default: 1, min: 0, max: 10, step: 1 },
          { id: 'stop', label: 'Stop', control: 'slider', unit: '', default: 5, min: 1, max: 15, step: 1 },
          { id: 'step', label: 'Step', control: 'slider', unit: '', default: 1, min: 1, max: 5, step: 1 },
        ],
        outputs: [
          { id: 'count', label: 'Iterations', unit: '', formula: 'max(0, ceil((stop - start) / step))', precision: 0 },
        ],
        visualization: { type: 'programming', program_mode: 'for_loop' },
      },
    },
    'Python For Loop',
  );
  const exec = createSimulationExecutor(res.simulation);
  assert.equal(exec.getState().outputs.count, 4);
  assert.equal(exec.getProgramTrace()?.total, 10);
});

// 7. Computer Science – Binary Search
t('7. Computer Science – Binary Search deterministic trace', async () => {
  const traceFound = buildBinarySearchTrace({ size: 9, spacing: 5, target: 35 });
  assert.equal(traceFound.foundIndex, 6);
  assert.ok(traceFound.comparisons <= 4);

  const traceMiss = buildBinarySearchTrace({ size: 9, spacing: 5, target: 99 });
  assert.equal(traceMiss.foundIndex, -1);

  const res = await runSpec(
    {
      simulation_necessary: true,
      necessity_reason: 'Shows how halving the search window cuts comparisons.',
      topic: 'Binary Search',
      subject: 'Computer Science',
      simulation: {
        id: 'sim_bs',
        simulation_type: 'programming',
        title: 'Binary Search Tracer',
        description: 'Trace low, mid, high pointers.',
        variables: [
          { id: 'size', label: 'List Size', control: 'slider', unit: '', default: 9, min: 3, max: 15, step: 1 },
          { id: 'target', label: 'Target', control: 'number', unit: '', default: 35, min: 0, max: 100, step: 5 },
        ],
        outputs: [
          { id: 'max_steps', label: 'Max Steps', unit: '', formula: 'ceil(log(size + 1) / log(2))', precision: 0 },
        ],
        visualization: { type: 'programming', program_mode: 'binary_search' },
      },
    },
    'Binary Search',
  );
  const exec = createSimulationExecutor(res.simulation);
  assert.equal(exec.getProgramTrace()?.foundIndex, 6);
  assert.equal(exec.getState().outputs.max_steps, 4);
});

// 8. Economics – Supply and Demand
t('8. Economics – Supply & Demand equilibrium & curve intersection', async () => {
  const res = await runSpec(
    {
      simulation_necessary: true,
      necessity_reason: 'Shifting supply or demand updates equilibrium price and quantity.',
      topic: 'Supply and Demand',
      subject: 'Economics',
      simulation: {
        id: 'sim_sd',
        simulation_type: 'economic',
        title: 'Supply & Demand Market',
        description: 'Shift demand and supply curves to observe equilibrium.',
        variables: [
          { id: 'd_shift', label: 'Demand Shift', control: 'slider', unit: '', default: 0, min: -20, max: 20, step: 2 },
          { id: 's_shift', label: 'Supply Shift', control: 'slider', unit: '', default: 0, min: -20, max: 20, step: 2 },
        ],
        outputs: [
          { id: 'eq_q', label: 'Equilibrium Qty', unit: 'units', formula: '(100 + d_shift + s_shift) / 2', precision: 1 },
          { id: 'eq_p', label: 'Equilibrium Price', unit: '$', formula: '100 + d_shift - eq_q', precision: 2 },
        ],
        visualization: {
          type: 'economic',
          x_label: 'Quantity',
          y_label: 'Price',
          x_min: 0,
          x_max: 100,
          y_min: 0,
          y_max: 120,
          curves: [
            { id: 'demand', label: 'Demand', formula_x: '100 + d_shift - x' },
            { id: 'supply', label: 'Supply', formula_x: 'x - s_shift' },
          ],
        },
      },
    },
    'Supply and Demand',
  );
  const exec = createSimulationExecutor(res.simulation);
  closeTo(exec.getState().outputs.eq_q, 50, 0.01);
  closeTo(exec.getState().outputs.eq_p, 50, 0.01);
  exec.setVariable('d_shift', 20);
  closeTo(exec.getState().outputs.eq_q, 60, 0.01);
  closeTo(exec.getState().outputs.eq_p, 60, 0.01);
});

// 9. Agriculture – Seed Germination
t('9. Agriculture – Seed Germination environmental model', async () => {
  const res = await runSpec(
    {
      simulation_necessary: true,
      necessity_reason: 'Moisture and temperature strongly govern germination rate.',
      topic: 'Seed Germination',
      subject: 'Agriculture',
      simulation: {
        id: 'sim_seed',
        simulation_type: 'process',
        title: 'Seed Germination Lab',
        description: 'Simplified moisture, temperature, and aeration model.',
        variables: [
          { id: 'moisture', label: 'Soil Moisture', control: 'slider', unit: '%', default: 60, min: 0, max: 100, step: 5 },
          { id: 'temp', label: 'Temperature', control: 'slider', unit: '°C', default: 25, min: 0, max: 45, step: 1 },
          { id: 'oxygen', label: 'Aeration', control: 'toggle', unit: '', default: 1, min: 0, max: 1, step: 1 },
        ],
        outputs: [
          { id: 'germ_rate', label: 'Germination %', unit: '%', formula: 'oxygen * round(100 * clamp(1 - abs(moisture - 60) / 60, 0, 1) * clamp(1 - abs(temp - 25) / 20, 0, 1), 1)', precision: 1, min_display: 0, max_display: 100 },
        ],
        visualization: { type: 'process', primary_output_id: 'germ_rate' },
      },
    },
    'Seed Germination',
  );
  const exec = createSimulationExecutor(res.simulation);
  closeTo(exec.getState().outputs.germ_rate, 100, 0.1, 'ideal conditions');
  exec.setVariable('oxygen', 0);
  closeTo(exec.getState().outputs.germ_rate, 0, 0.1, 'no oxygen');
});

// 10. Business – Profit and Loss
t('10. Business – Profit and Loss model', async () => {
  const res = await runSpec(
    {
      simulation_necessary: true,
      necessity_reason: 'Adjusting price, unit cost, and volume reveals break-even and profit.',
      topic: 'Profit and Loss',
      subject: 'Business',
      simulation: {
        id: 'sim_pl',
        simulation_type: 'general',
        title: 'Profit & Loss Calculator',
        description: 'Test pricing, cost, and volume.',
        variables: [
          { id: 'price', label: 'Selling Price', control: 'slider', unit: '$', default: 100, min: 10, max: 200, step: 5 },
          { id: 'cost', label: 'Unit Cost', control: 'slider', unit: '$', default: 60, min: 10, max: 150, step: 5 },
          { id: 'units', label: 'Units Sold', control: 'slider', unit: '', default: 50, min: 0, max: 200, step: 5 },
          { id: 'fixed', label: 'Fixed Cost', control: 'number', unit: '$', default: 500, min: 0, max: 5000, step: 100 },
        ],
        outputs: [
          { id: 'revenue', label: 'Revenue', unit: '$', formula: 'price * units', precision: 2 },
          { id: 'total_cost', label: 'Total Cost', unit: '$', formula: 'cost * units + fixed', precision: 2 },
          { id: 'profit', label: 'Profit', unit: '$', formula: 'revenue - total_cost', precision: 2 },
          { id: 'margin_pct', label: 'Margin %', unit: '%', formula: 'revenue > 0 ? (profit / revenue) * 100 : 0', precision: 1 },
        ],
        visualization: { type: 'general', primary_output_id: 'profit' },
      },
    },
    'Profit and Loss',
  );
  const exec = createSimulationExecutor(res.simulation);
  closeTo(exec.getState().outputs.revenue, 5000, 0.01);
  closeTo(exec.getState().outputs.total_cost, 3500, 0.01);
  closeTo(exec.getState().outputs.profit, 1500, 0.01);
  closeTo(exec.getState().outputs.margin_pct, 30, 0.1);
});

// 11. Unsuitable topic -> simulation_necessary: false
t('11. Unsuitable topic sets simulation_necessary: false', async () => {
  const res = await runSpec(
    {
      simulation_necessary: false,
      necessity_reason: 'A biographical essay on a poet has no numeric parameters to simulate.',
      topic: 'Biography of Rabindranath Tagore',
      subject: 'Literature',
      simulation: null,
    },
    'Biography of Rabindranath Tagore',
  );
  assert.equal(res.simulation_necessary, false);
  assert.equal(res.simulation, null);
  assert.ok(res.necessity_reason.includes('no numeric parameters'));
});

// 12. Security: reject unsafe formulas
t('12. Security blocks eval, window, Math.*, __proto__, new Function, unknown var', () => {
  const unsafeFormulas = [
    'eval(1)',
    'window.location',
    'Math.max(1,2)',
    '__proto__',
    'new Function("return 1")()',
    'unknown_secret + 1',
    'process.exit(0)',
  ];
  for (const formula of unsafeFormulas) {
    const out = validateSimulationResult(
      {
        simulation_necessary: true,
        topic: 'Security Probe',
        simulation: {
          id: 'bad',
          simulation_type: 'general',
          title: 'Bad',
          description: 'Bad',
          variables: [{ id: 'a', label: 'A', control: 'slider', unit: '', default: 1, min: 0, max: 10, step: 1 }],
          outputs: [{ id: 'out', label: 'Out', unit: '', formula }],
          visualization: { type: 'general' },
        },
      },
      { topicFallback: 'Security', subjectFallback: null, language: 'English', studentLevel: 'beginner' },
    );
    assert.equal(out.ok, false, `Formula should have been rejected: ${formula}`);
    assert.ok(out.issues.some((m) => m.toLowerCase().includes('unsafe') || m.toLowerCase().includes('invalid')));
  }
});

// 13. Retry recovery + persistent 502
t('13. Retry recovery succeeds after bad JSON, persistent bad JSON throws 502', async () => {
  let calls = 0;
  const recovered = await generateSimulation(
    { topicText: 'Simple Ratio' },
    {
      maxRetries: 1,
      aiCaller: async () => {
        calls++;
        if (calls === 1) return 'NOT JSON';
        return JSON.stringify({
          simulation_necessary: true,
          topic: 'Simple Ratio',
          simulation: {
            id: 'sim_r',
            simulation_type: 'math',
            title: 'Ratio Explorer',
            description: 'Explore a / b',
            variables: [
              { id: 'a', label: 'a', control: 'slider', unit: '', default: 6, min: 1, max: 20, step: 1 },
              { id: 'b', label: 'b', control: 'slider', unit: '', default: 2, min: 1, max: 10, step: 1 },
            ],
            outputs: [{ id: 'ratio', label: 'a/b', unit: '', formula: 'a / b', precision: 2 }],
            visualization: { type: 'math' },
          },
        });
      },
    },
  );
  assert.equal(calls, 2);
  assert.equal(recovered.simulation?.id, 'sim_r');

  await assert.rejects(
    () =>
      generateSimulation(
        { topicText: 'Broken' },
        { maxRetries: 1, aiCaller: async () => '{still broken' },
      ),
    (err: { status?: number; code?: string }) => err.status === 502 && err.code === 'INVALID_AI_RESPONSE',
  );
});

// 14. Offline fallback honored cleanly
t('14. Offline fallback returns safe generic explorer', async () => {
  const res = await generateSimulation(
    { topicText: 'Elasticity', allowOfflineFallback: true },
    { forceOfflineFallback: true },
  );
  assert.equal(res.generation_mode, 'offline_fallback');
  assert.equal(res.simulation_necessary, true);
  const exec = createSimulationExecutor(res.simulation);
  closeTo(exec.getState().outputs.y, 20, 0.01);
});

// 15. Isolated HTTP integration tests + regression checks on all 6 prior endpoints
t('15. HTTP API endpoints & regressions on prior endpoints', async () => {
  const port = 4317;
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
    // Wait for /api/health
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`${base}/api/health`);
        if (r.ok) {
          const h = (await r.json()) as { endpoints: string[]; aiEnabled: boolean };
          assert.equal(h.aiEnabled, false);
          assert.ok(h.endpoints.includes('/api/simulation/generate'));
          assert.ok(h.endpoints.includes('/api/simulation/validate'));
          ready = true;
          break;
        }
      } catch {
        // Retry
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(ready, 'Server did not become ready in time');

    // /api/simulation/generate -> 400 empty, 503 no AI, 200 offline fallback
    const emptyRes = await fetch(`${base}/api/simulation/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(emptyRes.status, 400);

    const noAiRes = await fetch(`${base}/api/simulation/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topicText: "Ohm's Law" }),
    });
    assert.equal(noAiRes.status, 503);

    const offlineRes = await fetch(`${base}/api/simulation/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topicText: "Ohm's Law", allowOfflineFallback: true }),
    });
    assert.equal(offlineRes.status, 200);
    const offlineJson = (await offlineRes.json()) as { generation_mode: string };
    assert.equal(offlineJson.generation_mode, 'offline_fallback');

    // /api/simulation/validate -> 200 valid, 400 unsafe
    const validRes = await fetch(`${base}/api/simulation/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        simulation_necessary: true,
        topic: 'Square Area',
        simulation: {
          id: 'sq',
          simulation_type: 'math',
          title: 'Square Area',
          description: 'A = s^2',
          variables: [{ id: 's', label: 'Side', control: 'slider', unit: 'm', default: 4, min: 1, max: 20, step: 1 }],
          outputs: [{ id: 'area', label: 'Area', unit: 'm²', formula: 's^2' }],
          visualization: { type: 'math' },
        },
      }),
    });
    assert.equal(validRes.status, 200);
    const validJson = (await validRes.json()) as { valid: boolean };
    assert.equal(validJson.valid, true);

    const badRes = await fetch(`${base}/api/simulation/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        simulation_necessary: true,
        topic: 'Evil',
        simulation: {
          id: 'bad',
          simulation_type: 'general',
          title: 'Evil',
          description: 'bad',
          variables: [{ id: 'x', label: 'x', control: 'slider', unit: '', default: 1, min: 0, max: 5, step: 1 }],
          outputs: [{ id: 'y', label: 'y', unit: '', formula: 'window.alert(x)' }],
          visualization: { type: 'general' },
        },
      }),
    });
    assert.equal(badRes.status, 400);
    const badJson = (await badRes.json()) as { valid: boolean; errors: string[] };
    assert.equal(badJson.valid, false);
    assert.ok(badJson.errors.length > 0);

    // Regression checks on all 6 prior endpoints (verify mounted & return expected 400/503 without keys)
    const priorEndpoints = [
      '/api/concept/analyze',
      '/api/teaching/select',
      '/api/explanation/generate',
      '/api/visual/generate',
      '/api/learning/sequence',
      '/api/generate-simulator',
    ];
    for (const ep of priorEndpoints) {
      const r = await fetch(`${base}${ep}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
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
  console.log(`\nSimulation Engine Tests: ${passed}/${cases.length} passed.`);
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
