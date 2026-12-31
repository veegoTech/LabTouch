/**
 * LabTouch — Interactive Visual Viewer Shell
 * Adds meaningful student interactions around any rendered visual:
 * - Multiple visual switcher tabs
 * - Hover / Click component inspector panel
 * - Zoom in / Zoom out / Reset + pointer drag pan
 * - Show / Hide labels toggle
 * - Stage highlighter (for process, flowchart, timeline)
 * - Full-screen mode & SVG export (Unicode/Tamil-safe filename)
 * - Switches EN/TA labels seamlessly without re-calling AI
 */

import { renderVisualByType } from './renderers.js';

function sanitizeFileSlug(title) {
  const cleaned = String(title || 'labtouch-visual')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'labtouch-visual';
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

export function renderVisualWorkspace(container, result, strings, langCode = 'en') {
  if (!container || !result) return;
  const S = strings;
  const visuals = Array.isArray(result.visuals) ? result.visuals : [];

  let activeIdx = 0;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let showLabels = true;
  let activeId = null;
  let highlightStage = null;
  let currentSvgNode = null;

  const shell = el('div', 'vis-shell');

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

  if (result.visual_necessary === false || visuals.length === 0) {
    shell.appendChild(el('div', 'info-box', result.necessity_reason || S.notNecessary));
    container.innerHTML = '';
    container.appendChild(shell);
    return;
  }

  // Warnings / accuracy notices
  const allWarnings = [...(result.warnings || []), ...(result.validation?.warnings || [])];
  if (allWarnings.length > 0) {
    const warnBox = el('div', 'info-box');
    warnBox.textContent = allWarnings[0];
    shell.appendChild(warnBox);
  }

  // Visual switcher tabs when multiple visuals exist
  const tabBar = el('div', 'vis-tabs');
  if (visuals.length > 1) {
    visuals.forEach((v, i) => {
      const btn = el('button', `vis-tab${i === activeIdx ? ' active' : ''}`, v.title);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        activeIdx = i;
        zoom = 1;
        panX = 0;
        panY = 0;
        activeId = null;
        highlightStage = null;
        draw();
      });
      tabBar.appendChild(btn);
    });
    shell.appendChild(tabBar);
  }

  // Stage wrapper + toolbar
  const frameWrap = el('div', 'vis-frame-wrap');
  const toolbar = el('div', 'vis-toolbar');
  const toolbarTitle = el('span', 'vis-toolbar-title', '');
  const btnGroup = el('div', 'vis-btn-group');

  const zoomOutBtn = el('button', 'btn-quiet', '−');
  zoomOutBtn.type = 'button';
  zoomOutBtn.setAttribute('aria-label', S.zoomOut);
  const zoomInBtn = el('button', 'btn-quiet', '+');
  zoomInBtn.type = 'button';
  zoomInBtn.setAttribute('aria-label', S.zoomIn);
  const resetBtn = el('button', 'btn-quiet', S.reset);
  resetBtn.type = 'button';
  const labelsBtn = el('button', 'btn-quiet', S.hideLabels);
  labelsBtn.type = 'button';
  const fsBtn = el('button', 'btn-quiet', S.fullscreen);
  fsBtn.type = 'button';
  const dlBtn = el('button', 'btn-quiet', S.downloadSvg);
  dlBtn.type = 'button';

  btnGroup.append(zoomOutBtn, zoomInBtn, resetBtn, labelsBtn, dlBtn, fsBtn);
  toolbar.append(toolbarTitle, btnGroup);

  const stageArea = el('div', 'vis-stage-area');
  const canvasHost = el('div', 'vis-canvas-host');
  stageArea.appendChild(canvasHost);

  // Stage highlighter row (populated dynamically for process/flowchart/timeline)
  const stageBar = el('div', 'vis-stage-bar');

  // Connected explanation inspector panel
  const inspector = el('div', 'vis-inspector');
  const inspectorBadge = el('span', 'explore-badge', S.inspectorBadge);
  const inspectorTitle = el('strong', 'vis-inspector-title', S.inspectorPromptTitle);
  const inspectorBody = el('p', 'exp-body', S.inspectorPromptBody);
  inspector.append(inspectorBadge, inspectorTitle, inspectorBody);

  // Accuracy notes footer
  const notesBox = el('div', 'vis-notes');

  frameWrap.append(toolbar, stageBar, stageArea, inspector);
  shell.append(frameWrap, notesBox);

  // Drag pan state
  let dragging = false;
  let startX = 0;
  let startY = 0;
  stageArea.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.vis-node')) return;
    dragging = true;
    startX = e.clientX - panX;
    startY = e.clientY - panY;
    stageArea.setPointerCapture?.(e.pointerId);
  });
  stageArea.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    panX = e.clientX - startX;
    panY = e.clientY - startY;
    canvasHost.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  });
  const stopDrag = () => { dragging = false; };
  stageArea.addEventListener('pointerup', stopDrag);
  stageArea.addEventListener('pointercancel', stopDrag);

  function applyTransform() {
    canvasHost.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
  }

  zoomInBtn.addEventListener('click', () => {
    zoom = Math.min(2.6, Math.round((zoom + 0.25) * 100) / 100);
    applyTransform();
  });
  zoomOutBtn.addEventListener('click', () => {
    zoom = Math.max(0.6, Math.round((zoom - 0.25) * 100) / 100);
    applyTransform();
  });
  resetBtn.addEventListener('click', () => {
    zoom = 1;
    panX = 0;
    panY = 0;
    highlightStage = null;
    draw();
  });
  labelsBtn.addEventListener('click', () => {
    showLabels = !showLabels;
    labelsBtn.textContent = showLabels ? S.hideLabels : S.showLabels;
    draw();
  });
  fsBtn.addEventListener('click', () => {
    const next = !frameWrap.classList.contains('is-fullscreen');
    frameWrap.classList.toggle('is-fullscreen', next);
    fsBtn.textContent = next ? S.exitFullscreen : S.fullscreen;
  });
  dlBtn.addEventListener('click', () => {
    if (!currentSvgNode) return;
    const spec = visuals[activeIdx];
    const xml = new XMLSerializer().serializeToString(currentSvgNode);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeFileSlug(spec.title)}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  function draw() {
    const spec = visuals[activeIdx];
    const title = (langCode === 'ta' && spec.title_i18n?.ta) || (langCode === 'en' && spec.title_i18n?.en) || spec.title;
    toolbarTitle.textContent = `${title} · ${spec.visual_type.replace(/_/g, ' ')}`;

    // Update active tab styles
    Array.from(tabBar.children).forEach((b, i) => b.classList.toggle('active', i === activeIdx));

    // Render stage chips for step-based visuals
    stageBar.innerHTML = '';
    const stageCount =
      spec.visual_type === 'timeline'
        ? (spec.timeline_events || []).length
        : spec.visual_type === 'process_diagram' || spec.visual_type === 'flowchart'
          ? (spec.components || []).length
          : 0;
    stageBar.hidden = stageCount < 2;
    if (stageCount >= 2) {
      const allBtn = el('button', `vis-stage-chip${highlightStage === null ? ' active' : ''}`, S.allStages);
      allBtn.type = 'button';
      allBtn.addEventListener('click', () => {
        highlightStage = null;
        draw();
      });
      stageBar.appendChild(allBtn);
      for (let i = 1; i <= stageCount; i++) {
        const chip = el('button', `vis-stage-chip${highlightStage === i ? ' active' : ''}`, `${S.stagePrefix} ${i}`);
        chip.type = 'button';
        chip.addEventListener('click', () => {
          highlightStage = highlightStage === i ? null : i;
          draw();
        });
        stageBar.appendChild(chip);
      }
    }

    const rendered = renderVisualByType(
      spec,
      { showLabels, langCode, activeId, highlightStage },
      {
        onInspect: (item) => {
          activeId = item.id;
          inspectorBadge.textContent = item.type || S.inspectorBadge;
          inspectorTitle.textContent = item.label;
          inspectorBody.textContent = item.description || spec.description || S.inspectorPromptBody;
          draw();
        },
      },
    );

    canvasHost.innerHTML = '';
    canvasHost.appendChild(rendered);
    currentSvgNode = rendered.tagName?.toLowerCase() === 'svg' ? rendered : null;
    dlBtn.hidden = !currentSvgNode;
    applyTransform();

    notesBox.innerHTML = '';
    if (Array.isArray(spec.accuracy_notes) && spec.accuracy_notes.length > 0) {
      notesBox.textContent = spec.accuracy_notes.join(' · ');
    }
  }

  container.innerHTML = '';
  container.appendChild(shell);
  draw();
}
