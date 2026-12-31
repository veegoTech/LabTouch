/**
 * LabTouch — Universal Step-by-Step & Animation Player
 * Features:
 * - Play / Pause / Resume / Restart / Next / Previous / Replay Step
 * - Speed selector (0.5x, 1x, 1.5x, 2x) + Auto Play vs Step-by-Step mode toggle
 * - Progress bar, Step X / N indicator & clickable step navigation chips
 * - Live visual synchronisation (reuses renderVisualByType from js/visuals/renderers.js!)
 * - Animated variable/state tracker & active code/formula callout
 * - Optional checkpoint question between steps with revealable answer
 * - Student takeaway box
 * - Respects prefers-reduced-motion, visibilitychange & keyboard (ArrowLeft/Right, Space)
 * - Uses discrete timers (zero continuous 60Hz CPU waste)
 */

import { renderVisualByType } from '../visuals/renderers.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function getLocalized(primary, i18n, langCode) {
  if (i18n && typeof i18n === 'object') {
    if (langCode === 'ta' && i18n.ta) return i18n.ta;
    if (langCode === 'en' && i18n.en) return i18n.en;
  }
  return primary || '';
}

let activeCleanup = null;

export function renderSequencePlayer(container, result, strings, langCode = 'en') {
  if (!container || !result) return;
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }

  const S = strings;
  const steps = Array.isArray(result.steps) ? result.steps : [];
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const shell = el('div', 'seq-shell');

  // Header
  const header = el('div', 'exp-header');
  const titleWrap = el('div', '');
  const metaRow = el('div', 'viewer-meta-row');
  if (result.subject) metaRow.appendChild(el('span', 'viewer-meta', result.subject));
  metaRow.appendChild(
    el(
      'span',
      `source-badge ${result.generation_mode === 'ai' ? 'is-ai' : ''}`,
      result.generation_mode === 'ai' ? S.badgeAi : S.badgeOffline,
    ),
  );
  titleWrap.append(metaRow, el('h2', 'viewer-title', result.topic));
  header.appendChild(titleWrap);
  shell.appendChild(header);

  if (result.sequence_necessary === false || steps.length === 0) {
    shell.appendChild(el('div', 'info-box', result.necessity_reason || S.notNecessary));
    container.innerHTML = '';
    container.appendChild(shell);
    return;
  }

  if (Array.isArray(result.warnings) && result.warnings.length > 0) {
    shell.appendChild(el('div', 'info-box', result.warnings[0]));
  }

  let currentIndex = 0;
  let isPlaying = false;
  let autoMode = !reducedMotion && result.animation_config?.default_mode === 'auto';
  let speed = 1;
  let timerId = null;

  const frame = el('div', 'seq-frame');
  frame.setAttribute('tabindex', '0');
  frame.setAttribute('aria-label', result.topic);

  // Progress bar & header counter
  const progressBarWrap = el('div', 'seq-progress-wrap');
  const progressFill = el('div', 'seq-progress-fill');
  progressBarWrap.appendChild(progressFill);

  const topBar = el('div', 'seq-topbar');
  const counterEl = el('span', 'seq-counter tabular', '');
  const phaseBadge = el('span', 'explore-badge', '');
  topBar.append(counterEl, phaseBadge);

  // Main dual layout: Visual stage (left) + Step lesson card (right)
  const mainGrid = el('div', 'seq-grid');
  const stagePanel = el('div', 'seq-stage-panel');
  const visualHost = el('div', 'seq-visual-host');
  const statePanel = el('div', 'seq-state-panel');
  stagePanel.append(visualHost, statePanel);

  const lessonPanel = el('div', 'seq-lesson-panel');
  const stepTitle = el('h3', 'seq-step-title', '');
  const stepExp = el('p', 'exp-body', '');
  const activeCodeBox = el('pre', 'exp-pre seq-code-box');
  const activeCode = el('code', 'mono', '');
  activeCodeBox.appendChild(activeCode);
  const takeawayBox = el('div', 'seq-takeaway');
  const checkpointBox = el('div', 'seq-checkpoint');
  lessonPanel.append(stepTitle, stepExp, activeCodeBox, takeawayBox, checkpointBox);
  mainGrid.append(stagePanel, lessonPanel);

  // Step navigation chips
  const navChips = el('div', 'seq-chips');

  // Controls strip
  const controlsBar = el('div', 'seq-controls');
  const leftBtns = el('div', 'seq-btn-group');
  const prevBtn = el('button', 'btn-quiet', `← ${S.prev}`);
  prevBtn.type = 'button';
  const playBtn = el('button', 'btn btn-primary seq-play-btn', S.play);
  playBtn.type = 'button';
  const nextBtn = el('button', 'btn-quiet', `${S.next} →`);
  nextBtn.type = 'button';
  const replayBtn = el('button', 'btn-quiet', S.replayStep);
  replayBtn.type = 'button';
  const restartBtn = el('button', 'btn-quiet', S.restart);
  restartBtn.type = 'button';
  leftBtns.append(prevBtn, playBtn, nextBtn, replayBtn, restartBtn);

  const rightBtns = el('div', 'seq-btn-group');
  const modeBtn = el('button', 'btn-quiet', '');
  modeBtn.type = 'button';
  const speedSelect = el('select', 'select-input seq-speed-select');
  speedSelect.setAttribute('aria-label', S.speedLabel);
  [0.5, 1, 1.5, 2].forEach((sp) => {
    const opt = el('option', '', `${sp}×`);
    opt.value = String(sp);
    if (sp === speed) opt.selected = true;
    speedSelect.appendChild(opt);
  });
  rightBtns.append(modeBtn, speedSelect);
  controlsBar.append(leftBtns, rightBtns);

  frame.append(topBar, progressBarWrap, mainGrid, navChips, controlsBar);
  shell.appendChild(frame);

  function stopTimer() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function scheduleNext() {
    stopTimer();
    if (!isPlaying) return;
    if (currentIndex >= steps.length - 1) {
      isPlaying = false;
      updatePlayLabel();
      return;
    }
    const baseMs = steps[currentIndex]?.transition?.auto_advance_ms || 3800;
    const waitMs = Math.max(900, Math.round(baseMs / speed));
    timerId = setTimeout(() => {
      currentIndex += 1;
      renderCurrentStep(true);
      scheduleNext();
    }, waitMs);
  }

  function updatePlayLabel() {
    if (isPlaying) playBtn.textContent = S.pause;
    else if (currentIndex > 0 && currentIndex < steps.length - 1) playBtn.textContent = S.resume;
    else playBtn.textContent = S.play;
    modeBtn.textContent = autoMode ? S.modeAuto : S.modeManual;
  }

  function triggerStepAnimation(effect) {
    if (reducedMotion || effect === 'none') return;
    lessonPanel.classList.remove('seq-anim-fade', 'seq-anim-slide', 'seq-anim-pulse');
    void lessonPanel.offsetWidth; // Force clean restart for replay button
    if (effect === 'slide') lessonPanel.classList.add('seq-anim-slide');
    else if (effect === 'pulse') lessonPanel.classList.add('seq-anim-pulse');
    else lessonPanel.classList.add('seq-anim-fade');
  }

  function renderVisualStage(step) {
    visualHost.innerHTML = '';
    if (result.visual_spec) {
      try {
        const rendered = renderVisualByType(
          result.visual_spec,
          {
            showLabels: true,
            langCode,
            activeId: step.highlighted_components?.[0] || null,
            highlightStage: step.visual_state?.stage_index || step.step_number,
          },
          {
            onInspect: (item) => {
              // Jump to the step highlighting this clicked component if one matches
              const matchIdx = steps.findIndex(
                (st) => st.highlighted_components?.includes(item.id),
              );
              if (matchIdx >= 0 && matchIdx !== currentIndex) {
                isPlaying = false;
                stopTimer();
                currentIndex = matchIdx;
                renderCurrentStep(true);
              }
            },
          },
        );
        visualHost.appendChild(rendered);
        return;
      } catch {
        // Fall through to clean step track fallback
      }
    }

    // Compact SVG animated stage progression when no external VisualSpec is attached
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const W = 560;
    const H = 180;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'vis-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `${result.topic} progress stage ${step.step_number} of ${steps.length}`);

    const bg = document.createElementNS(ns, 'rect');
    bg.setAttribute('width', String(W));
    bg.setAttribute('height', String(H));
    bg.setAttribute('rx', '12');
    bg.setAttribute('fill', '#f8fbff');
    svg.appendChild(bg);

    const track = document.createElementNS(ns, 'line');
    track.setAttribute('x1', '48');
    track.setAttribute('y1', '90');
    track.setAttribute('x2', String(W - 48));
    track.setAttribute('y2', '90');
    track.setAttribute('stroke', '#cbd5e1');
    track.setAttribute('stroke-width', '8');
    track.setAttribute('stroke-linecap', 'round');
    svg.appendChild(track);

    const span = steps.length > 1 ? (W - 96) / (steps.length - 1) : 0;
    const activeX = 48 + currentIndex * span;

    const doneLine = document.createElementNS(ns, 'line');
    doneLine.setAttribute('x1', '48');
    doneLine.setAttribute('y1', '90');
    doneLine.setAttribute('x2', String(activeX));
    doneLine.setAttribute('y2', '90');
    doneLine.setAttribute('stroke', '#2563eb');
    doneLine.setAttribute('stroke-width', '8');
    doneLine.setAttribute('stroke-linecap', 'round');
    svg.appendChild(doneLine);

    steps.forEach((st, idx) => {
      const cx = 48 + idx * span;
      const isCur = idx === currentIndex;
      const isPast = idx < currentIndex;
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', String(cx));
      c.setAttribute('cy', '90');
      c.setAttribute('r', isCur ? '20' : '13');
      c.setAttribute('fill', isCur ? '#f59e0b' : isPast ? '#0d9488' : '#ffffff');
      c.setAttribute('stroke', isCur ? '#b45309' : isPast ? '#0f766e' : '#94a3b8');
      c.setAttribute('stroke-width', '3');
      c.style.cursor = 'pointer';
      c.addEventListener('click', () => {
        isPlaying = false;
        stopTimer();
        currentIndex = idx;
        renderCurrentStep(true);
      });
      svg.appendChild(c);

      const t = document.createElementNS(ns, 'text');
      t.setAttribute('x', String(cx));
      t.setAttribute('y', '95');
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('font-size', isCur ? '14' : '12');
      t.setAttribute('font-weight', '800');
      t.setAttribute('fill', isCur || isPast ? '#ffffff' : '#475569');
      t.textContent = String(idx + 1);
      svg.appendChild(t);
    });

    const caption = document.createElementNS(ns, 'text');
    caption.setAttribute('x', String(W / 2));
    caption.setAttribute('y', '146');
    caption.setAttribute('text-anchor', 'middle');
    caption.setAttribute('font-size', '13.5');
    caption.setAttribute('font-weight', '700');
    caption.setAttribute('fill', '#1e40af');
    caption.textContent = step.visual_state?.motion_hint || step.visual_state?.phase || getLocalized(step.title, step.title_i18n, langCode);
    svg.appendChild(caption);

    visualHost.appendChild(svg);
  }

  function renderCurrentStep(animate = false) {
    const step = steps[currentIndex];
    const pct = Math.round(((currentIndex + 1) / steps.length) * 100);
    progressFill.style.width = `${pct}%`;
    counterEl.textContent = `${S.stepLabel} ${currentIndex + 1} / ${steps.length}`;
    phaseBadge.textContent = step.visual_state?.phase || result.sequence_type.replace(/_/g, ' ');

    stepTitle.textContent = getLocalized(step.title, step.title_i18n, langCode);
    stepExp.textContent = getLocalized(step.explanation, step.explanation_i18n, langCode);

    if (step.active_code_or_formula) {
      activeCodeBox.hidden = false;
      activeCode.textContent = step.active_code_or_formula;
    } else {
      activeCodeBox.hidden = true;
    }

    // Live variable / state chips
    statePanel.innerHTML = '';
    const stateEntries = Object.entries(step.state || {});
    if (stateEntries.length > 0) {
      statePanel.hidden = false;
      statePanel.appendChild(el('span', 'seq-state-label', S.stateTitle));
      const grid = el('div', 'seq-state-grid');
      stateEntries.forEach(([k, v]) => {
        const chip = el('div', 'seq-state-chip');
        chip.append(el('span', 'seq-state-key mono', k), el('strong', 'seq-state-val mono', v === null ? 'null' : String(v)));
        grid.appendChild(chip);
      });
      statePanel.appendChild(grid);
    } else {
      statePanel.hidden = true;
    }

    // Student takeaway
    takeawayBox.innerHTML = '';
    if (step.student_takeaway) {
      takeawayBox.hidden = false;
      takeawayBox.append(el('strong', '', `${S.takeawayLabel}: `), el('span', '', step.student_takeaway));
    } else {
      takeawayBox.hidden = true;
    }

    // Optional checkpoint between steps
    checkpointBox.innerHTML = '';
    if (step.checkpoint) {
      checkpointBox.hidden = false;
      checkpointBox.append(el('strong', 'seq-cp-q', `❓ ${step.checkpoint.question}`));
      const ans = el('p', 'exp-kc-answer', step.checkpoint.answer);
      ans.hidden = true;
      const revealBtn = el('button', 'btn-quiet', S.showAnswer);
      revealBtn.type = 'button';
      revealBtn.addEventListener('click', () => {
        ans.hidden = !ans.hidden;
        revealBtn.textContent = ans.hidden ? S.showAnswer : S.hideAnswer;
      });
      checkpointBox.append(revealBtn, ans);
    } else {
      checkpointBox.hidden = true;
    }

    // Step chips
    navChips.innerHTML = '';
    steps.forEach((st, idx) => {
      const btn = el(
        'button',
        `seq-chip${idx === currentIndex ? ' active' : idx < currentIndex ? ' done' : ''}`,
        `${idx + 1}. ${getLocalized(st.title, st.title_i18n, langCode).slice(0, 18)}`,
      );
      btn.type = 'button';
      btn.addEventListener('click', () => {
        isPlaying = false;
        stopTimer();
        currentIndex = idx;
        renderCurrentStep(true);
      });
      navChips.appendChild(btn);
    });

    prevBtn.disabled = currentIndex === 0;
    nextBtn.disabled = currentIndex === steps.length - 1;
    updatePlayLabel();
    renderVisualStage(step);
    if (animate) triggerStepAnimation(step.transition?.effect || 'highlight');
  }

  prevBtn.addEventListener('click', () => {
    if (currentIndex <= 0) return;
    isPlaying = false;
    stopTimer();
    currentIndex -= 1;
    renderCurrentStep(true);
  });

  nextBtn.addEventListener('click', () => {
    if (currentIndex >= steps.length - 1) return;
    isPlaying = false;
    stopTimer();
    currentIndex += 1;
    renderCurrentStep(true);
  });

  playBtn.addEventListener('click', () => {
    if (isPlaying) {
      isPlaying = false;
      stopTimer();
    } else {
      if (currentIndex >= steps.length - 1) currentIndex = 0;
      autoMode = true;
      isPlaying = true;
      renderCurrentStep(true);
      scheduleNext();
    }
    updatePlayLabel();
  });

  replayBtn.addEventListener('click', () => {
    triggerStepAnimation(steps[currentIndex]?.transition?.effect || 'pulse');
  });

  restartBtn.addEventListener('click', () => {
    isPlaying = false;
    stopTimer();
    currentIndex = 0;
    renderCurrentStep(true);
  });

  modeBtn.addEventListener('click', () => {
    autoMode = !autoMode;
    if (!autoMode) {
      isPlaying = false;
      stopTimer();
    } else if (!reducedMotion) {
      isPlaying = true;
      scheduleNext();
    }
    updatePlayLabel();
  });

  speedSelect.addEventListener('change', (e) => {
    speed = Number(e.target.value) || 1;
    if (isPlaying) scheduleNext();
  });

  frame.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'BUTTON') return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      nextBtn.click();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prevBtn.click();
    } else if (e.key === ' ') {
      e.preventDefault();
      playBtn.click();
    }
  });

  const onVisChange = () => {
    if (document.hidden && isPlaying) {
      isPlaying = false;
      stopTimer();
      updatePlayLabel();
    }
  };
  document.addEventListener('visibilitychange', onVisChange);

  activeCleanup = () => {
    stopTimer();
    document.removeEventListener('visibilitychange', onVisChange);
  };

  container.innerHTML = '';
  container.appendChild(shell);
  renderCurrentStep(false);
}
