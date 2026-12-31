/**
 * LabTouch — Browser-Based Educational Video Player (Mode A)
 * Reuses renderVisualByType() from ../visuals/renderers.js for live animated
 * diagrams/flowcharts/concept maps/timelines inside each scene!
 *
 * Features:
 * - Animated scene transitions (fade, slide, zoom, wipe) respecting prefers-reduced-motion
 * - Play / Pause / Restart / Previous / Next / Timeline Scrubber / Speed (0.75x–2x)
 * - Optional browser speechSynthesis narration (EN & TA voice selection + silent fallback)
 * - Toggleable synchronised captions & clickable Transcript Panel
 * - Full-screen mode & keyboard controls
 * - Honest Mode B status badge (external AI video provider availability)
 */

import { renderVisualByType } from '../visuals/renderers.js';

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

function localized(obj, field, langCode = 'en') {
  const m = obj?.[`${field}_i18n`];
  if (m && m[langCode]) return m[langCode];
  return obj?.[field] || '';
}

function formatTime(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

/**
 * Synthesize a lightweight reusable VisualSpec for a scene so renderVisualByType()
 * renders an actual educational diagram/flowchart/concept map/timeline instead of a static slide!
 */
function buildSceneVisualSpec(scene, langCode) {
  if (scene.visual_spec && scene.visual_spec.visual_type) {
    return scene.visual_spec;
  }
  const labels = Array.isArray(scene.on_screen_labels) && scene.on_screen_labels.length
    ? scene.on_screen_labels
    : (scene.key_points || []).slice(0, 4);

  if (labels.length < 2) return null;

  const mapKind = {
    diagram: 'educational_diagram',
    process_diagram: 'process_diagram',
    flowchart: 'flowchart',
    concept_map: 'concept_map',
    timeline: 'timeline',
  };
  const vt = mapKind[scene.visual_kind];
  if (!vt) return null;

  if (vt === 'timeline') {
    return {
      visual_type: 'timeline',
      title: localized(scene, 'title', langCode),
      timeline_events: labels.map((lbl, idx) => ({
        date_label: `Step ${idx + 1}`,
        sort_year: idx + 1,
        title: lbl,
        description: scene.key_points?.[idx] || '',
      })),
    };
  }

  const components = labels.map((lbl, idx) => ({
    id: `sc_${idx}`,
    label: lbl,
    type: idx === 0 ? 'main' : idx === labels.length - 1 ? 'output' : 'process',
    description: scene.key_points?.[idx] || scene.visual_description || '',
    stage: idx + 1,
  }));

  const relationships = components.slice(0, -1).map((c, idx) => ({
    from: c.id,
    to: components[idx + 1].id,
    label: '',
    direction: 'directed',
  }));

  return {
    visual_type: vt,
    title: localized(scene, 'title', langCode),
    components,
    relationships,
  };
}

export function renderVideoPlayer(container, plan, strings = {}, langCode = 'en') {
  if (!container) return;
  // Clean up any previous player timer & speech
  if (typeof container._labtouchVideoCleanup === 'function') {
    container._labtouchVideoCleanup();
  }
  container.innerHTML = '';
  if (!plan || !Array.isArray(plan.scenes) || plan.scenes.length === 0) return;

  const S = {
    badgeBrowser: 'Browser Explainer Video (Mode A)',
    badgeOffline: 'Offline Scenes',
    play: 'Play',
    pause: 'Pause',
    restart: 'Restart',
    prev: 'Prev Scene',
    next: 'Next Scene',
    captionsOn: 'Captions: ON',
    captionsOff: 'Captions: OFF',
    voiceOn: 'Narration: ON',
    voiceOff: 'Narration: OFF',
    voiceUnavailable: 'Speech narration unavailable on this browser — captions stay active.',
    voiceNoDownload: 'Note: Browser narration plays live and does not export downloadable audio files.',
    fullscreen: 'Full Screen',
    exitFullscreen: 'Exit Full Screen',
    transcriptTitle: 'Full Transcript & Scene Jump',
    sceneLabel: 'Scene',
    speedLabel: 'Speed',
    externalLabel: 'External AI Video (Mode B)',
    objectivesTitle: 'Learning Objectives',
    ...strings,
  };

  const scenes = plan.scenes;
  const totalDuration = scenes.reduce((acc, s) => acc + (s.duration_seconds || 10), 0);
  const sceneStarts = [];
  let running = 0;
  for (const s of scenes) {
    sceneStarts.push(running);
    running += s.duration_seconds || 10;
  }

  let currentIdx = 0;
  let elapsedInScene = 0;
  let isPlaying = false;
  let speed = 1;
  let captionsVisible = true;
  let voiceEnabled = typeof window !== 'undefined' && 'speechSynthesis' in window;
  let timer = null;
  let keywordIdx = 0;
  let keywordTimer = null;

  const supportsSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;

  function stopSpeech() {
    if (supportsSpeech) {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }
  }

  function speakScene(scene) {
    stopSpeech();
    if (!voiceEnabled || !supportsSpeech) return;
    const text = localized(scene, 'narration', langCode);
    if (!text) return;
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = Math.max(0.6, Math.min(2, speed));
      const isTamil = langCode === 'ta' || plan.language === 'Tamil';
      utter.lang = isTamil ? 'ta-IN' : 'en-US';
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const match = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(isTamil ? 'ta' : 'en'));
      if (match) utter.voice = match;
      window.speechSynthesis.speak(utter);
    } catch {
      // Fall back gracefully to silent caption mode
    }
  }

  function stopTimers() {
    if (timer) { clearInterval(timer); timer = null; }
    if (keywordTimer) { clearInterval(keywordTimer); keywordTimer = null; }
    stopSpeech();
  }

  container._labtouchVideoCleanup = () => {
    isPlaying = false;
    stopTimers();
  };

  // Root shell
  const card = el('div', { className: 'vid-card', tabindex: '0', role: 'region', 'aria-label': localized(plan, 'video_title', langCode) });

  // Header
  const head = el('div', { className: 'vid-header' });
  const badges = el('div', { className: 'vid-badges' });
  badges.appendChild(el('span', { className: 'vid-pill is-mode' }, S.badgeBrowser));
  if (plan.subject) badges.appendChild(el('span', { className: 'vid-pill is-subject' }, plan.subject));
  if (plan.generation_mode === 'offline_fallback') badges.appendChild(el('span', { className: 'vid-pill is-offline' }, S.badgeOffline));
  badges.appendChild(el('span', { className: 'vid-pill' }, `${scenes.length} scenes · ${formatTime(totalDuration)}`));
  head.appendChild(badges);
  head.appendChild(el('h2', { className: 'vid-title' }, localized(plan, 'video_title', langCode)));
  if (plan.teaching_style) head.appendChild(el('p', { className: 'vid-style-note' }, plan.teaching_style));
  card.appendChild(head);

  // Player screen (visual stage + caption overlay)
  const viewport = el('div', { className: 'vid-viewport' });
  const screen = el('div', { className: 'vid-screen' });
  const captionBar = el('div', { className: 'vid-caption-bar', 'aria-live': 'polite' });
  viewport.appendChild(screen);
  viewport.appendChild(captionBar);
  card.appendChild(viewport);

  // Timeline scrubber
  const timelineWrap = el('div', { className: 'vid-timeline-wrap' });
  const timeInfo = el('div', { className: 'vid-time-info mono' });
  const timeline = el('div', { className: 'vid-timeline', role: 'group', 'aria-label': 'Scene timeline' });
  const segEls = scenes.map((sc, i) => {
    const seg = el('button', {
      type: 'button',
      className: 'vid-seg',
      style: `flex:${sc.duration_seconds || 10}`,
      title: `${S.sceneLabel} ${i + 1}: ${localized(sc, 'title', langCode)}`,
      'aria-label': `${S.sceneLabel} ${i + 1}: ${localized(sc, 'title', langCode)}`,
    });
    const fill = el('span', { className: 'vid-seg-fill' });
    seg.appendChild(fill);
    seg.addEventListener('click', () => {
      jumpToScene(i, isPlaying);
    });
    timeline.appendChild(seg);
    return { seg, fill };
  });
  timelineWrap.appendChild(timeline);
  timelineWrap.appendChild(timeInfo);
  card.appendChild(timelineWrap);

  // Main controls bar
  const ctrlBar = el('div', { className: 'vid-controls' });
  const leftCtrl = el('div', { className: 'vid-btn-group' });
  const prevBtn = el('button', { type: 'button', className: 'btn btn-quiet' }, `⏮ ${S.prev}`);
  const playBtn = el('button', { type: 'button', className: 'btn btn-primary vid-play-btn' }, `▶ ${S.play}`);
  const nextBtn = el('button', { type: 'button', className: 'btn btn-quiet' }, `${S.next} ⏭`);
  const restartBtn = el('button', { type: 'button', className: 'btn-quiet' }, `↻ ${S.restart}`);
  leftCtrl.append(prevBtn, playBtn, nextBtn, restartBtn);

  const rightCtrl = el('div', { className: 'vid-btn-group' });
  const speedSel = el('select', { className: 'select-input vid-speed-sel', 'aria-label': S.speedLabel });
  [0.75, 1, 1.25, 1.5, 2].forEach((sp) => {
    const o = el('option', { value: String(sp) }, `${sp}×`);
    if (sp === 1) o.selected = true;
    speedSel.appendChild(o);
  });
  const capBtn = el('button', { type: 'button', className: 'btn-quiet vid-toggle-btn' }, S.captionsOn);
  const voiceBtn = el('button', { type: 'button', className: 'btn-quiet vid-toggle-btn' }, voiceEnabled ? S.voiceOn : S.voiceOff);
  voiceBtn.disabled = !supportsSpeech;
  const fsBtn = el('button', { type: 'button', className: 'btn-quiet vid-toggle-btn' }, S.fullscreen);
  rightCtrl.append(speedSel, capBtn, voiceBtn, fsBtn);
  ctrlBar.append(leftCtrl, rightCtrl);
  card.appendChild(ctrlBar);

  // Honest narration & Mode B status notes
  const notes = el('div', { className: 'vid-notes' });
  notes.appendChild(el('span', {}, supportsSpeech ? S.voiceNoDownload : S.voiceUnavailable));
  if (plan.external_provider && !plan.external_provider.configured) {
    notes.appendChild(el('span', { className: 'vid-ext-note' }, `${S.externalLabel}: ${plan.external_provider.message}`));
  }
  card.appendChild(notes);

  // Transcript panel
  const transSec = el('details', { className: 'vid-transcript', open: true });
  transSec.appendChild(el('summary', {}, S.transcriptTitle));
  const transList = el('div', { className: 'vid-trans-list' });
  const transRows = scenes.map((sc, i) => {
    const row = el('button', { type: 'button', className: 'vid-trans-row' });
    row.appendChild(el('span', { className: 'vid-trans-num mono' }, `${i + 1}`));
    const body = el('span', { className: 'vid-trans-body' });
    body.appendChild(el('strong', {}, `${localized(sc, 'title', langCode)} (${sc.duration_seconds}s)`));
    body.appendChild(el('span', {}, localized(sc, 'narration', langCode)));
    row.appendChild(body);
    row.addEventListener('click', () => jumpToScene(i, isPlaying));
    transList.appendChild(row);
    return row;
  });
  transSec.appendChild(transList);
  card.appendChild(transSec);

  container.appendChild(card);

  function updateProgressUI() {
    const cur = scenes[currentIdx];
    const dur = cur.duration_seconds || 10;
    const totalElapsed = sceneStarts[currentIdx] + Math.min(dur, elapsedInScene);
    timeInfo.textContent = `${S.sceneLabel} ${currentIdx + 1}/${scenes.length} · ${formatTime(totalElapsed)} / ${formatTime(totalDuration)}`;
    segEls.forEach(({ seg, fill }, i) => {
      seg.classList.toggle('is-active', i === currentIdx);
      if (i < currentIdx) fill.style.width = '100%';
      else if (i > currentIdx) fill.style.width = '0%';
      else fill.style.width = `${Math.min(100, (elapsedInScene / dur) * 100)}%`;
    });
    transRows.forEach((row, i) => row.classList.toggle('is-active', i === currentIdx));
  }

  function renderCurrentScene(animate = true) {
    const sc = scenes[currentIdx];
    screen.className = `vid-screen vid-theme-${sc.background_theme || 'sky'}${animate ? ` vid-trans-${sc.transition || 'fade'}` : ''}`;
    screen.innerHTML = '';

    // Scene header bar
    const scTop = el('div', { className: 'vid-scene-top' });
    scTop.appendChild(el('span', { className: 'vid-scene-chip' }, `${S.sceneLabel} ${sc.scene_number}`));
    scTop.appendChild(el('h3', { className: 'vid-scene-title' }, localized(sc, 'title', langCode)));
    screen.appendChild(scTop);

    // Body layout: visual on left, key points / code / formula on right
    const body = el('div', { className: 'vid-scene-body' });
    const visualCol = el('div', { className: 'vid-visual-col' });

    if (sc.code_snippet) {
      const pre = el('pre', { className: 'vid-code' });
      pre.appendChild(el('code', {}, sc.code_snippet));
      visualCol.appendChild(pre);
    } else {
      const vSpec = buildSceneVisualSpec(sc, langCode);
      if (vSpec) {
        const svgWrap = el('div', { className: 'vid-reused-visual' });
        const node = renderVisualByType(vSpec, { langCode, showLabels: true, highlightStage: sc.motion === 'step_highlight' ? 1 : null }, {});
        if (node) svgWrap.appendChild(node);
        visualCol.appendChild(svgWrap);
      } else {
        const cardVis = el('div', { className: `vid-graphic-card ${sc.motion === 'pulse' ? 'vid-anim-pulse' : ''}` });
        if (sc.formula) cardVis.appendChild(el('div', { className: 'vid-formula mono' }, sc.formula));
        cardVis.appendChild(el('p', { className: 'vid-vis-desc' }, sc.visual_description));
        if (sc.on_screen_labels?.length) {
          const chips = el('div', { className: 'vid-label-chips' });
          sc.on_screen_labels.forEach((lbl) => chips.appendChild(el('span', { className: 'vid-label-chip' }, lbl)));
          cardVis.appendChild(chips);
        }
        visualCol.appendChild(cardVis);
      }
    }

    const textCol = el('div', { className: 'vid-text-col' });
    if (sc.formula && !textCol.querySelector('.vid-formula')) {
      textCol.appendChild(el('div', { className: 'vid-formula-badge mono' }, sc.formula));
    }
    if (sc.key_points?.length) {
      const ul = el('ul', { className: 'vid-points' });
      sc.key_points.forEach((pt, idx) => {
        const li = el('li', { className: idx === 0 ? 'vid-point is-hl' : 'vid-point' }, pt);
        ul.appendChild(li);
      });
      textCol.appendChild(ul);
    }
    if (sc.animation_instruction) {
      textCol.appendChild(el('div', { className: 'vid-anim-note' }, `Motion: ${sc.animation_instruction}`));
    }
    body.append(visualCol, textCol);
    screen.appendChild(body);

    // Captions
    captionBar.hidden = !captionsVisible;
    captionBar.textContent = localized(sc, 'caption', langCode);

    // Subtle step highlight cycling inside scene
    if (keywordTimer) clearInterval(keywordTimer);
    keywordIdx = 0;
    const points = textCol.querySelectorAll('.vid-point');
    if (points.length > 1) {
      keywordTimer = setInterval(() => {
        keywordIdx = (keywordIdx + 1) % points.length;
        points.forEach((p, idx) => p.classList.toggle('is-hl', idx === keywordIdx));
      }, Math.max(1800, Math.round(((sc.duration_seconds || 10) * 1000) / points.length / speed)));
    }

    prevBtn.disabled = currentIdx === 0;
    nextBtn.disabled = currentIdx >= scenes.length - 1;
    updateProgressUI();
  }

  function startPlayback() {
    if (!document.body.contains(card)) return;
    isPlaying = true;
    playBtn.textContent = `⏸ ${S.pause}`;
    speakScene(scenes[currentIdx]);
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      if (!document.body.contains(card)) {
        stopTimers();
        return;
      }
      elapsedInScene += 0.25 * speed;
      const dur = scenes[currentIdx].duration_seconds || 10;
      if (elapsedInScene >= dur) {
        if (currentIdx < scenes.length - 1) {
          currentIdx++;
          elapsedInScene = 0;
          renderCurrentScene(true);
          speakScene(scenes[currentIdx]);
        } else {
          elapsedInScene = dur;
          pausePlayback();
        }
      }
      updateProgressUI();
    }, 250);
  }

  function pausePlayback() {
    isPlaying = false;
    playBtn.textContent = `▶ ${S.play}`;
    stopTimers();
  }

  function jumpToScene(idx, autoResume = false) {
    const clamped = Math.max(0, Math.min(scenes.length - 1, idx));
    stopTimers();
    currentIdx = clamped;
    elapsedInScene = 0;
    renderCurrentScene(true);
    if (autoResume) startPlayback();
  }

  playBtn.addEventListener('click', () => {
    if (isPlaying) pausePlayback();
    else {
      if (currentIdx === scenes.length - 1 && elapsedInScene >= (scenes[currentIdx].duration_seconds || 10)) {
        currentIdx = 0;
        elapsedInScene = 0;
        renderCurrentScene(true);
      }
      startPlayback();
    }
  });
  prevBtn.addEventListener('click', () => jumpToScene(currentIdx - 1, isPlaying));
  nextBtn.addEventListener('click', () => jumpToScene(currentIdx + 1, isPlaying));
  restartBtn.addEventListener('click', () => jumpToScene(0, true));

  speedSel.addEventListener('change', () => {
    speed = Number(speedSel.value) || 1;
    if (isPlaying) speakScene(scenes[currentIdx]);
  });

  capBtn.addEventListener('click', () => {
    captionsVisible = !captionsVisible;
    capBtn.textContent = captionsVisible ? S.captionsOn : S.captionsOff;
    captionBar.hidden = !captionsVisible;
  });

  voiceBtn.addEventListener('click', () => {
    voiceEnabled = !voiceEnabled;
    voiceBtn.textContent = voiceEnabled ? S.voiceOn : S.voiceOff;
    if (!voiceEnabled) stopSpeech();
    else if (isPlaying) speakScene(scenes[currentIdx]);
  });

  fsBtn.addEventListener('click', () => {
    const next = !viewport.classList.contains('is-fullscreen');
    viewport.classList.toggle('is-fullscreen', next);
    fsBtn.textContent = next ? S.exitFullscreen : S.fullscreen;
  });

  card.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === ' ') {
      e.preventDefault();
      playBtn.click();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      nextBtn.click();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prevBtn.click();
    } else if (e.key === 'c' || e.key === 'C') {
      capBtn.click();
    } else if (e.key === 'Escape' && viewport.classList.contains('is-fullscreen')) {
      fsBtn.click();
    }
  });

  renderCurrentScene(false);
}
