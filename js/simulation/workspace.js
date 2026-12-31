/**
 * LabTouch — Universal Interactive Simulation Workspace
 * Connects createSimulationExecutor + renderSimulationVisual with:
 * - Responsive live stage + output cards + formula strip
 * - Interactive controls (slider+number, number, toggle, select, Reset)
 * - Experiment Mode (preset cards + snapshot comparison table)
 * - Observation questions (revealable answers), model limitations, takeaway
 * - Instant bilingual label switching (en/ta) with ZERO extra API calls
 */

import { createSimulationExecutor } from './executor.js';
import { renderSimulationVisual } from './renderers.js';

function el(tag, attrs = {}, text = null) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else node.setAttribute(k, String(v));
  }
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function localized(item, langCode = 'en') {
  if (!item) return '';
  if (item.label_i18n && item.label_i18n[langCode]) return item.label_i18n[langCode];
  if (item.title_i18n && item.title_i18n[langCode]) return item.title_i18n[langCode];
  return item.label || item.title || item.id || '';
}

function fmt(val, precision = 2) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) ? String(val) : val.toFixed(Math.max(0, Math.min(4, precision)));
}

export function renderSimulationWorkspace(container, result, strings = {}, langCode = 'en') {
  if (!container) return;
  container.innerHTML = '';
  if (!result) return;

  const S = {
    badgeAi: 'AI Simulation',
    badgeOffline: 'Offline Explorer',
    notNecessary: 'An interactive simulation is not required for this topic.',
    controlsTitle: 'Controls',
    outputsTitle: 'Live Results',
    formulasTitle: 'Formulas',
    resetBtn: 'Reset',
    saveSnapshotBtn: 'Save Snapshot',
    clearSnapshotsBtn: 'Clear',
    snapshotsTitle: 'Compare Saved Runs',
    experimentsTitle: 'Guided Experiments',
    applyBtn: 'Apply',
    observationsTitle: 'Observation Questions',
    showAnswer: 'Show Answer',
    hideAnswer: 'Hide Answer',
    limitationsTitle: 'Model Notes & Limitations',
    objectivesTitle: 'Learning Objectives',
    takeawayLabel: 'Takeaway',
    ...strings,
  };

  const card = el('div', { className: 'simws-card' });

  // Header
  const header = el('div', { className: 'simws-header' });
  const badges = el('div', { className: 'simws-badges' });
  if (result.subject) badges.appendChild(el('span', { className: 'simws-pill is-subject' }, result.subject));
  badges.appendChild(
    el(
      'span',
      { className: result.generation_mode === 'ai' ? 'simws-pill is-ai' : 'simws-pill is-offline' },
      result.generation_mode === 'ai' ? S.badgeAi : S.badgeOffline,
    ),
  );
  if (result.simulation?.simulation_type) {
    badges.appendChild(el('span', { className: 'simws-pill' }, result.simulation.simulation_type));
  }
  header.appendChild(badges);
  header.appendChild(
    el('h2', { className: 'simws-title' }, result.simulation ? localized(result.simulation, langCode) : result.topic),
  );
  if (result.simulation?.description) {
    header.appendChild(el('p', { className: 'simws-desc' }, result.simulation.description));
  }
  card.appendChild(header);

  // If topic does not benefit from simulation
  if (!result.simulation_necessary || !result.simulation) {
    const empty = el('div', { className: 'simws-empty' });
    empty.appendChild(el('strong', {}, S.notNecessary));
    if (result.necessity_reason) empty.appendChild(el('p', {}, result.necessity_reason));
    card.appendChild(empty);
    container.appendChild(card);
    return;
  }

  const sim = result.simulation;
  const executor = createSimulationExecutor(sim);
  let traceStepIdx = 0;
  let playTimer = null;

  function stopPlay() {
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
    }
  }

  function togglePlay(totalSteps) {
    if (playTimer) {
      stopPlay();
      renderStageAndOutputs();
      return;
    }
    if (traceStepIdx >= totalSteps - 1) traceStepIdx = 0;
    playTimer = setInterval(() => {
      if (!document.body.contains(card)) {
        stopPlay();
        return;
      }
      if (traceStepIdx < totalSteps - 1) {
        traceStepIdx++;
        renderStageAndOutputs();
      } else {
        stopPlay();
        renderStageAndOutputs();
      }
    }, 950);
    renderStageAndOutputs();
  }

  // Main responsive 2-column grid (stage + outputs on left, controls on right)
  const mainGrid = el('div', { className: 'simws-grid' });
  const stageCol = el('div', { className: 'simws-stage-col' });
  const stageBox = el('div', { className: 'simws-stage' });
  const outputsBox = el('div', { className: 'simws-outputs-grid' });
  const formulaStrip = el('div', { className: 'simws-formulas' });
  stageCol.appendChild(stageBox);
  stageCol.appendChild(outputsBox);
  stageCol.appendChild(formulaStrip);

  const ctrlCol = el('div', { className: 'simws-ctrl-col' });
  const ctrlHeader = el('div', { className: 'simws-ctrl-header' });
  ctrlHeader.appendChild(el('h3', {}, S.controlsTitle));
  const resetBtn = el('button', { type: 'button', className: 'btn-quiet simws-reset-btn' }, S.resetBtn);
  ctrlHeader.appendChild(resetBtn);
  ctrlCol.appendChild(ctrlHeader);
  const ctrlList = el('div', { className: 'simws-ctrl-list' });
  ctrlCol.appendChild(ctrlList);

  const snapBar = el('div', { className: 'simws-snap-bar' });
  const snapBtn = el('button', { type: 'button', className: 'btn btn-teal simws-snap-btn' }, S.saveSnapshotBtn);
  snapBar.appendChild(snapBtn);
  ctrlCol.appendChild(snapBar);

  mainGrid.appendChild(stageCol);
  mainGrid.appendChild(ctrlCol);
  card.appendChild(mainGrid);

  // Comparison snapshots section
  const snapSection = el('div', { className: 'simws-subblock', hidden: true });
  card.appendChild(snapSection);

  // Map variable input elements so Reset / Experiment Presets stay synced
  const inputSyncFns = new Map();

  function renderStageAndOutputs() {
    const state = executor.getState();

    stageBox.innerHTML = '';
    stageBox.appendChild(
      renderSimulationVisual(sim, executor, {
        langCode,
        stepIdx: traceStepIdx,
        isPlaying: Boolean(playTimer),
        onTogglePlay: (totalSteps) => togglePlay(totalSteps),
        onStepChange: (nextIdx) => {
          stopPlay();
          traceStepIdx = Math.max(0, nextIdx);
          renderStageAndOutputs();
        },
      }),
    );

    outputsBox.innerHTML = '';
    for (const out of sim.outputs || []) {
      const val = state.outputs[out.id];
      const oCard = el('div', { className: 'simws-output-card' });
      oCard.appendChild(el('span', { className: 'simws-output-label' }, localized(out, langCode)));
      oCard.appendChild(
        el(
          'span',
          { className: 'simws-output-value mono' },
          `${fmt(val, out.precision)}${out.unit ? ' ' + out.unit : ''}`,
        ),
      );
      if (out.description) oCard.appendChild(el('span', { className: 'simws-output-desc' }, out.description));
      outputsBox.appendChild(oCard);
    }

    formulaStrip.innerHTML = '';
    if ((sim.outputs || []).length) {
      formulaStrip.appendChild(el('span', { className: 'simws-formula-kicker' }, S.formulasTitle));
      for (const out of sim.outputs) {
        formulaStrip.appendChild(el('code', { className: 'simws-formula-pill' }, `${out.id} = ${out.formula}`));
      }
    }
  }

  function renderSnapshots() {
    const snaps = executor.getSnapshots();
    snapSection.innerHTML = '';
    if (snaps.length === 0) {
      snapSection.hidden = true;
      return;
    }
    snapSection.hidden = false;
    const head = el('div', { className: 'simws-ctrl-header' });
    head.appendChild(el('h3', {}, S.snapshotsTitle));
    const clrBtn = el('button', { type: 'button', className: 'btn-quiet' }, S.clearSnapshotsBtn);
    clrBtn.addEventListener('click', () => {
      executor.clearSnapshots();
      renderSnapshots();
    });
    head.appendChild(clrBtn);
    snapSection.appendChild(head);

    const tableWrap = el('div', { className: 'simws-table-wrap' });
    const table = el('table', { className: 'simws-table' });
    const thead = el('thead');
    const hrow = el('tr');
    hrow.appendChild(el('th', {}, '#'));
    for (const v of sim.variables) hrow.appendChild(el('th', {}, `${localized(v, langCode)}${v.unit ? ` (${v.unit})` : ''}`));
    for (const o of sim.outputs) hrow.appendChild(el('th', {}, `${localized(o, langCode)}${o.unit ? ` (${o.unit})` : ''}`));
    thead.appendChild(hrow);
    table.appendChild(thead);

    const tbody = el('tbody');
    snaps.forEach((sn) => {
      const tr = el('tr');
      tr.appendChild(el('td', { className: 'simws-td-label' }, sn.label));
      for (const v of sim.variables) tr.appendChild(el('td', { className: 'mono' }, fmt(sn.values[v.id], 2)));
      for (const o of sim.outputs) tr.appendChild(el('td', { className: 'mono is-out' }, fmt(sn.outputs[o.id], o.precision)));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    snapSection.appendChild(tableWrap);
  }

  function syncAllControls() {
    const state = executor.getState();
    for (const [id, fn] of inputSyncFns.entries()) {
      fn(state.values[id]);
    }
  }

  // Build controls dynamically from spec.variables
  for (const v of sim.variables || []) {
    const row = el('div', { className: 'simws-ctrl-row' });
    const labelRow = el('div', { className: 'simws-ctrl-label-row' });
    const ctrlId = `simws-var-${v.id}`;
    labelRow.appendChild(el('label', { for: ctrlId, className: 'simws-ctrl-label' }, localized(v, langCode)));
    const valBadge = el('span', { className: 'simws-ctrl-val mono' }, `${v.default}${v.unit ? ' ' + v.unit : ''}`);
    labelRow.appendChild(valBadge);
    row.appendChild(labelRow);

    if (v.control === 'toggle') {
      const btn = el('button', {
        id: ctrlId,
        type: 'button',
        className: 'simws-toggle',
        'aria-pressed': v.default >= 0.5 ? 'true' : 'false',
      });
      const updateToggle = (num) => {
        const on = num >= 0.5;
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.classList.toggle('is-on', on);
        btn.textContent = on ? 'ON' : 'OFF';
        valBadge.textContent = on ? 'ON (1)' : 'OFF (0)';
      };
      updateToggle(v.default);
      btn.addEventListener('click', () => {
        stopPlay();
        const cur = executor.getState().values[v.id];
        const next = cur >= 0.5 ? 0 : 1;
        executor.setVariable(v.id, next);
        updateToggle(next);
        traceStepIdx = 0;
        renderStageAndOutputs();
      });
      inputSyncFns.set(v.id, updateToggle);
      row.appendChild(btn);
    } else if (v.control === 'select' && Array.isArray(v.options) && v.options.length > 0) {
      const sel = el('select', { id: ctrlId, className: 'select-input' });
      for (const opt of v.options) {
        const o = el('option', { value: String(opt.value) }, opt.label);
        if (opt.value === v.default) o.selected = true;
        sel.appendChild(o);
      }
      const updateSel = (num) => {
        sel.value = String(num);
        valBadge.textContent = `${num}${v.unit ? ' ' + v.unit : ''}`;
      };
      sel.addEventListener('change', () => {
        stopPlay();
        const num = Number(sel.value);
        executor.setVariable(v.id, num);
        updateSel(num);
        traceStepIdx = 0;
        renderStageAndOutputs();
      });
      inputSyncFns.set(v.id, updateSel);
      row.appendChild(sel);
    } else if (v.control === 'number') {
      const numInput = el('input', {
        id: ctrlId,
        type: 'number',
        className: 'simws-num-input mono',
        min: v.min,
        max: v.max,
        step: v.step,
        value: v.default,
      });
      const updateNum = (num) => {
        numInput.value = String(num);
        valBadge.textContent = `${num}${v.unit ? ' ' + v.unit : ''}`;
      };
      numInput.addEventListener('input', () => {
        const next = Number(numInput.value);
        if (!Number.isFinite(next)) return;
        const s = executor.setVariable(v.id, next);
        valBadge.textContent = `${s.values[v.id]}${v.unit ? ' ' + v.unit : ''}`;
        traceStepIdx = 0;
        renderStageAndOutputs();
      });
      inputSyncFns.set(v.id, updateNum);
      row.appendChild(numInput);
    } else {
      const sliderWrap = el('div', { className: 'simws-slider-wrap' });
      const range = el('input', {
        id: ctrlId,
        type: 'range',
        className: 'simws-slider',
        min: v.min,
        max: v.max,
        step: v.step,
        value: v.default,
      });
      const numBox = el('input', {
        type: 'number',
        className: 'simws-num-mini mono',
        'aria-label': `${localized(v, langCode)} value`,
        min: v.min,
        max: v.max,
        step: v.step,
        value: v.default,
      });
      const updateBoth = (num) => {
        range.value = String(num);
        numBox.value = String(num);
        valBadge.textContent = `${num}${v.unit ? ' ' + v.unit : ''}`;
      };
      range.addEventListener('input', () => {
        stopPlay();
        const s = executor.setVariable(v.id, Number(range.value));
        updateBoth(s.values[v.id]);
        traceStepIdx = 0;
        renderStageAndOutputs();
      });
      numBox.addEventListener('change', () => {
        stopPlay();
        const next = Number(numBox.value);
        if (!Number.isFinite(next)) return;
        const s = executor.setVariable(v.id, next);
        updateBoth(s.values[v.id]);
        traceStepIdx = 0;
        renderStageAndOutputs();
      });
      inputSyncFns.set(v.id, updateBoth);
      sliderWrap.appendChild(range);
      sliderWrap.appendChild(numBox);
      row.appendChild(sliderWrap);
    }

    ctrlList.appendChild(row);
  }

  resetBtn.addEventListener('click', () => {
    stopPlay();
    executor.reset();
    traceStepIdx = 0;
    syncAllControls();
    renderStageAndOutputs();
  });

  snapBtn.addEventListener('click', () => {
    executor.saveSnapshot();
    renderSnapshots();
  });

  // Guided Experiment Mode
  if (Array.isArray(sim.experiments) && sim.experiments.length > 0) {
    const expSec = el('div', { className: 'simws-subblock' });
    expSec.appendChild(el('h3', {}, S.experimentsTitle));
    const expGrid = el('div', { className: 'simws-exp-grid' });
    sim.experiments.forEach((exp) => {
      const eCard = el('div', { className: 'simws-exp-card' });
      eCard.appendChild(el('h4', {}, exp.title));
      eCard.appendChild(el('p', {}, exp.instruction));
      const insight = el('p', { className: 'simws-exp-insight', hidden: true }, exp.expected_insight);
      const applyBtn = el('button', { type: 'button', className: 'btn btn-primary simws-apply-btn' }, S.applyBtn);
      applyBtn.addEventListener('click', () => {
        stopPlay();
        executor.applyPreset(exp.preset_values);
        traceStepIdx = 0;
        syncAllControls();
        renderStageAndOutputs();
        if (exp.expected_insight) insight.hidden = false;
      });
      eCard.appendChild(applyBtn);
      if (exp.expected_insight) eCard.appendChild(insight);
      expGrid.appendChild(eCard);
    });
    expSec.appendChild(expGrid);
    card.appendChild(expSec);
  }

  // Observation questions
  if (Array.isArray(sim.observation_questions) && sim.observation_questions.length > 0) {
    const qSec = el('div', { className: 'simws-subblock' });
    qSec.appendChild(el('h3', {}, S.observationsTitle));
    const qList = el('div', { className: 'simws-obs-list' });
    sim.observation_questions.forEach((q) => {
      const item = el('div', { className: 'simws-obs-item' });
      item.appendChild(el('p', { className: 'simws-obs-q' }, q.question));
      const ans = el('p', { className: 'simws-obs-a', hidden: true }, q.answer);
      const toggle = el('button', { type: 'button', className: 'btn-quiet' }, S.showAnswer);
      toggle.addEventListener('click', () => {
        const show = ans.hidden;
        ans.hidden = !show;
        toggle.textContent = show ? S.hideAnswer : S.showAnswer;
      });
      item.appendChild(toggle);
      item.appendChild(ans);
      qList.appendChild(item);
    });
    qSec.appendChild(qList);
    card.appendChild(qSec);
  }

  // Model limitations & takeaway
  if ((sim.model_limitations || []).length > 0) {
    const lim = el('div', { className: 'simws-limitations' });
    lim.appendChild(el('strong', {}, S.limitationsTitle));
    const ul = el('ul');
    for (const m of sim.model_limitations) ul.appendChild(el('li', {}, m));
    lim.appendChild(ul);
    card.appendChild(lim);
  }

  if (sim.learning_takeaway) {
    const tk = el('div', { className: 'simws-takeaway' });
    tk.appendChild(el('strong', {}, `${S.takeawayLabel}: `));
    tk.appendChild(document.createTextNode(sim.learning_takeaway));
    card.appendChild(tk);
  }

  renderStageAndOutputs();
  container.appendChild(card);
}
