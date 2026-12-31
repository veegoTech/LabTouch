/**
 * LabTouch — Deterministic Universal Simulation Execution Engine
 * ZERO eval(), ZERO new Function(), ZERO arbitrary JS execution.
 * Uses compileNamedExpression from ../safe-math.js to evaluate outputs and curves.
 */

import { compileNamedExpression } from '../safe-math.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function roundTo(val, precision = 2) {
  if (!Number.isFinite(val)) return NaN;
  const p = Math.max(0, Math.min(6, Math.round(precision)));
  const f = Math.pow(10, p);
  return Math.round(val * f) / f;
}

/**
 * Deterministic Python-style `for i in range(start, stop, step)` execution trace.
 */
export function buildForLoopTrace(values = {}) {
  const startRaw = Number.isFinite(values.start) ? Math.round(values.start) : 0;
  const stopRaw = Number.isFinite(values.stop) ? Math.round(values.stop) : 5;
  const stepRaw = Number.isFinite(values.step) && Math.round(values.step) !== 0 ? Math.round(values.step) : 1;
  const start = clamp(startRaw, -50, 50);
  const stop = clamp(stopRaw, -50, 60);
  const step = clamp(stepRaw, -10, 10) || 1;
  const addFactor = Number.isFinite(values.multiplier) ? values.multiplier : 1;

  const lines = [
    'total = 0',
    `for i in range(${start}, ${stop}, ${step}):`,
    addFactor === 1 ? '    total = total + i' : `    total = total + i * ${addFactor}`,
    'print(total)',
  ];

  const steps = [];
  let total = 0;
  steps.push({
    stepIndex: 0,
    line: 0,
    label: 'Initialize total = 0',
    vars: { i: '—', total: 0, iteration: 0 },
    output: '',
  });

  let iter = 0;
  const maxIters = 25;
  if (step > 0) {
    for (let i = start; i < stop && iter < maxIters; i += step) {
      iter++;
      steps.push({
        stepIndex: steps.length,
        line: 1,
        label: `Check condition: i = ${i} < ${stop} (True)`,
        vars: { i, total, iteration: iter },
        output: '',
      });
      total = roundTo(total + i * addFactor, 2);
      steps.push({
        stepIndex: steps.length,
        line: 2,
        label: `Update total → ${total}`,
        vars: { i, total, iteration: iter },
        output: '',
      });
    }
  } else {
    for (let i = start; i > stop && iter < maxIters; i += step) {
      iter++;
      steps.push({
        stepIndex: steps.length,
        line: 1,
        label: `Check condition: i = ${i} > ${stop} (True)`,
        vars: { i, total, iteration: iter },
        output: '',
      });
      total = roundTo(total + i * addFactor, 2);
      steps.push({
        stepIndex: steps.length,
        line: 2,
        label: `Update total → ${total}`,
        vars: { i, total, iteration: iter },
        output: '',
      });
    }
  }

  steps.push({
    stepIndex: steps.length,
    line: 3,
    label: `Loop finished after ${iter} iteration(s). Print ${total}.`,
    vars: { i: 'done', total, iteration: iter },
    output: String(total),
  });

  return { lines, steps, total, iterations: iter };
}

/**
 * Deterministic Binary Search execution trace on a sorted arithmetic list.
 */
export function buildBinarySearchTrace(values = {}) {
  const rawSize = Number.isFinite(values.size) ? Math.round(values.size) : Number.isFinite(values.array_size) ? Math.round(values.array_size) : 9;
  const size = clamp(rawSize, 3, 15);
  const stepVal = Number.isFinite(values.spacing) && values.spacing > 0 ? Math.round(values.spacing) : 5;
  const arr = Array.from({ length: size }, (_, idx) => (idx + 1) * stepVal);

  const rawTarget =
    Number.isFinite(values.target)
      ? Math.round(values.target)
      : Number.isFinite(values.target_index)
        ? arr[clamp(Math.round(values.target_index), 0, size - 1)]
        : arr[Math.floor(size * 0.7)];

  const lines = [
    'low, high = 0, len(arr) - 1',
    'while low <= high:',
    '    mid = (low + high) // 2',
    '    if arr[mid] == target: return mid',
    '    elif arr[mid] < target: low = mid + 1',
    '    else: high = mid - 1',
    'return -1  # not found',
  ];

  const steps = [];
  let low = 0;
  let high = size - 1;
  let foundIndex = -1;
  let comparisons = 0;

  steps.push({
    stepIndex: 0,
    line: 0,
    label: `Start search for target ${rawTarget} in sorted list of ${size} items.`,
    vars: { low, mid: '—', high, target: rawTarget, comparisons: 0 },
    array: arr,
    low,
    mid: -1,
    high,
    foundIndex: -1,
  });

  while (low <= high && comparisons < 12) {
    const mid = Math.floor((low + high) / 2);
    comparisons++;
    const midVal = arr[mid];
    if (midVal === rawTarget) {
      foundIndex = mid;
      steps.push({
        stepIndex: steps.length,
        line: 3,
        label: `arr[${mid}] = ${midVal} matches target ${rawTarget}! Found at index ${mid}.`,
        vars: { low, mid, high, 'arr[mid]': midVal, comparisons },
        array: arr,
        low,
        mid,
        high,
        foundIndex: mid,
      });
      break;
    } else if (midVal < rawTarget) {
      steps.push({
        stepIndex: steps.length,
        line: 4,
        label: `arr[${mid}] = ${midVal} < ${rawTarget} → discard left half, set low = ${mid + 1}.`,
        vars: { low: mid + 1, mid, high, 'arr[mid]': midVal, comparisons },
        array: arr,
        low,
        mid,
        high,
        foundIndex: -1,
      });
      low = mid + 1;
    } else {
      steps.push({
        stepIndex: steps.length,
        line: 5,
        label: `arr[${mid}] = ${midVal} > ${rawTarget} → discard right half, set high = ${mid - 1}.`,
        vars: { low, mid, high: mid - 1, 'arr[mid]': midVal, comparisons },
        array: arr,
        low,
        mid,
        high,
        foundIndex: -1,
      });
      high = mid - 1;
    }
  }

  if (foundIndex === -1) {
    steps.push({
      stepIndex: steps.length,
      line: 6,
      label: `Search range empty (low=${low} > high=${high}). Target ${rawTarget} not found (-1).`,
      vars: { low, mid: '—', high, target: rawTarget, comparisons },
      array: arr,
      low,
      mid: -1,
      high,
      foundIndex: -1,
    });
  }

  return { lines, steps, array: arr, target: rawTarget, foundIndex, comparisons };
}

/**
 * Create a pure deterministic simulation executor for any validated SimulationSpec.
 */
export function createSimulationExecutor(spec) {
  const variables = Array.isArray(spec?.variables) ? spec.variables : [];
  const outputs = Array.isArray(spec?.outputs) ? spec.outputs : [];
  const curves = Array.isArray(spec?.visualization?.curves) ? spec.visualization.curves : [];

  const varById = new Map();
  const values = {};
  const availableNames = [];

  for (const v of variables) {
    varById.set(v.id, v);
    const lo = Number.isFinite(v.min) ? v.min : 0;
    const hi = Number.isFinite(v.max) ? v.max : 100;
    const def = Number.isFinite(v.default) ? v.default : lo;
    values[v.id] = clamp(def, lo, hi);
    availableNames.push(v.id);
  }

  // Compile output formulas strictly once
  const compiledOutputs = [];
  const outputScopeNames = [...availableNames];
  for (const o of outputs) {
    const fn = compileNamedExpression(o.formula, outputScopeNames);
    compiledOutputs.push({ spec: o, fn });
    outputScopeNames.push(o.id);
  }

  // Compile curve formulas strictly once (variables + outputs + x)
  const curveScopeNames = [...outputScopeNames, 'x'];
  const compiledCurves = curves.map((c) => ({
    spec: c,
    fn: compileNamedExpression(c.formula_x, curveScopeNames),
  }));

  const snapshots = [];

  function computeOutputs() {
    const scope = { ...values };
    const result = {};
    for (const entry of compiledOutputs) {
      const raw = entry.fn ? entry.fn(scope) : NaN;
      const prec = typeof entry.spec.precision === 'number' ? entry.spec.precision : 2;
      const val = Number.isFinite(raw) ? roundTo(raw, prec) : NaN;
      scope[entry.spec.id] = Number.isFinite(raw) ? raw : NaN;
      result[entry.spec.id] = val;
    }
    return { result, rawScope: scope };
  }

  function getState() {
    const { result, rawScope } = computeOutputs();
    return {
      values: { ...values },
      outputs: result,
      rawScope,
      snapshots: snapshots.map((s) => ({ ...s, values: { ...s.values }, outputs: { ...s.outputs } })),
    };
  }

  function setVariable(id, rawValue) {
    const meta = varById.get(id);
    if (!meta) return getState();
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return getState();
    values[id] = clamp(num, meta.min, meta.max);
    return getState();
  }

  function applyPreset(presetValues = {}) {
    if (!presetValues || typeof presetValues !== 'object') return getState();
    for (const [k, v] of Object.entries(presetValues)) {
      if (varById.has(k) && typeof v === 'number' && Number.isFinite(v)) {
        const meta = varById.get(k);
        values[k] = clamp(v, meta.min, meta.max);
      }
    }
    return getState();
  }

  function reset() {
    for (const v of variables) {
      values[v.id] = clamp(Number.isFinite(v.default) ? v.default : v.min, v.min, v.max);
    }
    return getState();
  }

  function evaluateCurve(formulaOrIndex, xMin = 0, xMax = 10, samples = 60) {
    let fn = null;
    if (typeof formulaOrIndex === 'number') {
      fn = compiledCurves[formulaOrIndex]?.fn || null;
    } else if (typeof formulaOrIndex === 'string') {
      const byId = compiledCurves.find((c) => c.spec.id === formulaOrIndex);
      fn = byId ? byId.fn : compileNamedExpression(formulaOrIndex, curveScopeNames);
    }
    if (!fn) return [];
    const { rawScope } = computeOutputs();
    const lo = Number.isFinite(xMin) ? xMin : 0;
    const hi = Number.isFinite(xMax) && xMax > lo ? xMax : lo + 10;
    const count = clamp(Math.round(samples), 10, 200);
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const x = lo + ((hi - lo) * i) / count;
      const y = fn({ ...rawScope, x });
      if (Number.isFinite(y)) {
        pts.push({ x: roundTo(x, 4), y: roundTo(y, 4) });
      }
    }
    return pts;
  }

  function saveSnapshot(label) {
    const { result } = computeOutputs();
    const snap = {
      id: `snap_${snapshots.length + 1}`,
      label: typeof label === 'string' && label.trim() ? label.trim().slice(0, 60) : `Run ${snapshots.length + 1}`,
      values: { ...values },
      outputs: { ...result },
    };
    snapshots.push(snap);
    if (snapshots.length > 8) snapshots.shift();
    return snap;
  }

  function getSnapshots() {
    return snapshots.map((s) => ({ ...s, values: { ...s.values }, outputs: { ...s.outputs } }));
  }

  function clearSnapshots() {
    snapshots.length = 0;
  }

  function getProgramTrace() {
    const mode = spec?.visualization?.program_mode;
    if (mode === 'binary_search') return buildBinarySearchTrace(values);
    if (mode === 'for_loop') return buildForLoopTrace(values);
    const lowerTopic = String(spec?.topic || '').toLowerCase();
    if (lowerTopic.includes('binary search')) return buildBinarySearchTrace(values);
    if (lowerTopic.includes('for loop') || lowerTopic.includes('loop')) return buildForLoopTrace(values);
    return null;
  }

  return {
    spec,
    getState,
    setVariable,
    applyPreset,
    reset,
    evaluateCurve,
    saveSnapshot,
    getSnapshots,
    clearSnapshots,
    getProgramTrace,
  };
}
