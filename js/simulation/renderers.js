/**
 * LabTouch — Reusable Universal Simulation Renderers (XSS-Safe SVG & DOM)
 * ZERO innerHTML with untrusted text, ZERO eval, ZERO hardcoded subject apps.
 *
 * Exports:
 * - ScientificSimulationRenderer
 * - MathSimulationRenderer
 * - ProgrammingSimulationRenderer
 * - EconomicSimulationRenderer
 * - ProcessSimulationRenderer
 * - GraphSimulationRenderer
 * - GeneralInteractiveRenderer
 * - renderSimulationVisual(spec, executor, opts)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const CURVE_PALETTE = ['#2563eb', '#dc2626', '#0d9488', '#d97706', '#7c3aed'];

function el(tag, attrs = {}, text = null) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = String(v);
    else if (k === 'textContent') node.textContent = String(v);
    else node.setAttribute(k, String(v));
  }
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    node.setAttribute(k, String(v));
  }
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function pickLabel(item, langCode = 'en') {
  if (!item) return '';
  if (item.label_i18n && item.label_i18n[langCode]) return item.label_i18n[langCode];
  if (item.title_i18n && item.title_i18n[langCode]) return item.title_i18n[langCode];
  return item.label || item.title || item.id || '';
}

function formatNum(val, precision = 2) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) ? String(val) : val.toFixed(Math.max(0, Math.min(4, precision)));
}

function computeBarRatio(val, meta) {
  if (!Number.isFinite(val)) return 0;
  const lo = typeof meta.min_display === 'number' && Number.isFinite(meta.min_display) ? meta.min_display : 0;
  const hi =
    typeof meta.max_display === 'number' && Number.isFinite(meta.max_display) && meta.max_display > lo
      ? meta.max_display
      : Math.max(lo + 10, Math.abs(val) * 1.4 || 100);
  return Math.max(0, Math.min(1, (val - lo) / (hi - lo)));
}

function buildCurveChartSvg(spec, executor, opts = {}) {
  const langCode = opts.langCode || 'en';
  const vis = spec.visualization || {};
  const curves = Array.isArray(vis.curves) ? vis.curves : [];
  const xMin = typeof vis.x_min === 'number' && Number.isFinite(vis.x_min) ? vis.x_min : 0;
  const xMax = typeof vis.x_max === 'number' && Number.isFinite(vis.x_max) && vis.x_max > xMin ? vis.x_max : xMin + 10;

  const series = curves.map((c, idx) => ({
    meta: c,
    color: c.color || CURVE_PALETTE[idx % CURVE_PALETTE.length],
    points: executor.evaluateCurve(idx, xMin, xMax, 70),
  }));

  let yMin = typeof vis.y_min === 'number' && Number.isFinite(vis.y_min) ? vis.y_min : Infinity;
  let yMax = typeof vis.y_max === 'number' && Number.isFinite(vis.y_max) ? vis.y_max : -Infinity;
  const autoMin = !Number.isFinite(yMin);
  const autoMax = !Number.isFinite(yMax);

  for (const s of series) {
    for (const p of s.points) {
      if (autoMin && p.y < yMin) yMin = p.y;
      if (autoMax && p.y > yMax) yMax = p.y;
    }
  }
  if (!Number.isFinite(yMin)) yMin = 0;
  if (!Number.isFinite(yMax)) yMax = 10;
  if (yMax <= yMin) yMax = yMin + 10;
  if (autoMin || autoMax) {
    const pad = (yMax - yMin) * 0.1;
    if (autoMin) yMin -= pad;
    if (autoMax) yMax += pad;
  }

  const W = 520;
  const H = 280;
  const ml = 56;
  const mr = 20;
  const mt = 24;
  const mb = 44;
  const pw = W - ml - mr;
  const ph = H - mt - mb;

  const tx = (x) => ml + ((x - xMin) / (xMax - xMin)) * pw;
  const ty = (y) => mt + (1 - (y - yMin) / (yMax - yMin)) * ph;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'simws-svg',
    role: 'img',
    'aria-label': spec.title || 'Simulation chart',
  });

  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, rx: 14, fill: '#f8fbff' }));

  // Subtle grid lines
  for (let i = 0; i <= 4; i++) {
    const gx = ml + (pw * i) / 4;
    const gy = mt + (ph * i) / 4;
    svg.appendChild(svgEl('line', { x1: gx, y1: mt, x2: gx, y2: mt + ph, stroke: '#e2ebf7', 'stroke-width': 1 }));
    svg.appendChild(svgEl('line', { x1: ml, y1: gy, x2: ml + pw, y2: gy, stroke: '#e2ebf7', 'stroke-width': 1 }));

    const xTick = xMin + ((xMax - xMin) * i) / 4;
    const yTick = yMax - ((yMax - yMin) * i) / 4;
    svg.appendChild(
      svgEl('text', { x: gx, y: mt + ph + 18, 'text-anchor': 'middle', 'font-size': 11, fill: '#526581' }, formatNum(xTick, 1)),
    );
    svg.appendChild(
      svgEl('text', { x: ml - 8, y: gy + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#526581' }, formatNum(yTick, 1)),
    );
  }

  // Zero axes highlight if inside range
  if (xMin < 0 && xMax > 0) {
    svg.appendChild(svgEl('line', { x1: tx(0), y1: mt, x2: tx(0), y2: mt + ph, stroke: '#64748b', 'stroke-width': 1.5 }));
  }
  if (yMin < 0 && yMax > 0) {
    svg.appendChild(svgEl('line', { x1: ml, y1: ty(0), x2: ml + pw, y2: ty(0), stroke: '#64748b', 'stroke-width': 1.5 }));
  }

  // Border frame
  svg.appendChild(svgEl('rect', { x: ml, y: mt, width: pw, height: ph, fill: 'none', stroke: '#94a3b8', 'stroke-width': 1.2 }));

  // Draw curves
  for (const s of series) {
    if (s.points.length < 2) continue;
    const d = s.points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${tx(p.x).toFixed(1)} ${ty(Math.max(yMin, Math.min(yMax, p.y))).toFixed(1)}`)
      .join(' ');
    svg.appendChild(
      svgEl('path', {
        d,
        fill: 'none',
        stroke: s.color,
        'stroke-width': 3,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
  }

  // Optional intersection marker for 2-curve economic/supply-demand style plots
  if (opts.showIntersection && series.length === 2 && series[0].points.length > 2 && series[1].points.length > 2) {
    const aPts = series[0].points;
    const bPts = series[1].points;
    let best = null;
    for (let i = 0; i < Math.min(aPts.length, bPts.length) - 1; i++) {
      const d1 = aPts[i].y - bPts[i].y;
      const d2 = aPts[i + 1].y - bPts[i + 1].y;
      if ((d1 <= 0 && d2 >= 0) || (d1 >= 0 && d2 <= 0)) {
        const denom = Math.abs(d1) + Math.abs(d2);
        const frac = denom > 0 ? Math.abs(d1) / denom : 0;
        const ix = aPts[i].x + (aPts[i + 1].x - aPts[i].x) * frac;
        const iy = aPts[i].y + (aPts[i + 1].y - aPts[i].y) * frac;
        best = { x: ix, y: iy };
        break;
      }
    }
    if (best && best.y >= yMin && best.y <= yMax) {
      const px = tx(best.x);
      const py = ty(best.y);
      svg.appendChild(svgEl('circle', { cx: px, cy: py, r: 7, fill: '#f59e0b', stroke: '#ffffff', 'stroke-width': 2.5 }));
      svg.appendChild(
        svgEl(
          'text',
          { x: Math.min(ml + pw - 60, px + 10), y: Math.max(mt + 14, py - 10), 'font-size': 11, 'font-weight': 700, fill: '#92400e' },
          `Eq (${formatNum(best.x, 1)}, ${formatNum(best.y, 1)})`,
        ),
      );
    }
  }

  // Optional roots highlight for math curve y = f(x)
  if (opts.showRoots && series.length >= 1 && yMin <= 0 && yMax >= 0) {
    const pts = series[0].points;
    for (let i = 0; i < pts.length - 1; i++) {
      const y1 = pts[i].y;
      const y2 = pts[i + 1].y;
      if ((y1 < 0 && y2 >= 0) || (y1 > 0 && y2 <= 0)) {
        const denom = Math.abs(y1) + Math.abs(y2);
        const frac = denom > 0 ? Math.abs(y1) / denom : 0;
        const rx = pts[i].x + (pts[i + 1].x - pts[i].x) * frac;
        svg.appendChild(svgEl('circle', { cx: tx(rx), cy: ty(0), r: 5.5, fill: '#0d9488', stroke: '#ffffff', 'stroke-width': 2 }));
      }
    }
  }

  // Axis labels
  if (vis.x_label) {
    svg.appendChild(svgEl('text', { x: ml + pw / 2, y: H - 10, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#334155' }, vis.x_label));
  }
  if (vis.y_label) {
    svg.appendChild(
      svgEl(
        'text',
        { x: 16, y: mt + ph / 2, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#334155', transform: `rotate(-90 16 ${mt + ph / 2})` },
        vis.y_label,
      ),
    );
  }

  // Legend
  const legendWrap = el('div', { className: 'simws-legend' });
  for (const s of series) {
    const item = el('span', { className: 'simws-legend-item' });
    item.appendChild(el('span', { className: 'simws-legend-swatch', style: `background:${s.color}` }));
    item.appendChild(document.createTextNode(pickLabel(s.meta, langCode)));
    legendWrap.appendChild(item);
  }

  const wrap = el('div', { className: 'simws-stage-inner' });
  wrap.appendChild(svg);
  if (series.length) wrap.appendChild(legendWrap);
  return wrap;
}

function buildLiveBarsStage(spec, executor, langCode = 'en', titleText = '') {
  const state = executor.getState();
  const outputs = spec.outputs || [];
  const wrap = el('div', { className: 'simws-stage-inner' });
  if (titleText) wrap.appendChild(el('div', { className: 'simws-stage-kicker' }, titleText));

  const W = 520;
  const barH = 26;
  const rowH = 54;
  const H = Math.max(150, 32 + outputs.length * rowH);
  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'simws-svg',
    role: 'img',
    'aria-label': spec.title || 'Live simulation meters',
  });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, rx: 14, fill: '#f8fbff' }));

  outputs.forEach((out, idx) => {
    const val = state.outputs[out.id];
    const ratio = computeBarRatio(val, out);
    const y = 20 + idx * rowH;
    const color = CURVE_PALETTE[idx % CURVE_PALETTE.length];
    const label = pickLabel(out, langCode);
    svg.appendChild(svgEl('text', { x: 20, y: y + 14, 'font-size': 12.5, 'font-weight': 700, fill: '#1e293b' }, label));
    svg.appendChild(
      svgEl(
        'text',
        { x: W - 20, y: y + 14, 'text-anchor': 'end', 'font-size': 13, 'font-weight': 800, fill: color },
        `${formatNum(val, out.precision)}${out.unit ? ' ' + out.unit : ''}`,
      ),
    );
    svg.appendChild(svgEl('rect', { x: 20, y: y + 22, width: W - 40, height: barH - 8, rx: 9, fill: '#e2ebf7' }));
    const fw = Math.max(val > 0 ? 6 : 0, Math.round((W - 40) * ratio));
    svg.appendChild(svgEl('rect', { x: 20, y: y + 22, width: fw, height: barH - 8, rx: 9, fill: color }));
  });

  wrap.appendChild(svg);
  return wrap;
}

export function ScientificSimulationRenderer(spec, executor, opts = {}) {
  const langCode = opts.langCode || 'en';
  if (spec.visualization?.curves?.length) {
    return buildCurveChartSvg(spec, executor, { ...opts, showRoots: false });
  }
  const state = executor.getState();
  const primaryMeta = spec.outputs.find((o) => o.id === spec.visualization?.primary_output_id) || spec.outputs[0];
  const primaryVal = primaryMeta ? state.outputs[primaryMeta.id] : NaN;
  const ratio = primaryMeta ? computeBarRatio(primaryVal, primaryMeta) : 0;

  const wrap = el('div', { className: 'simws-stage-inner' });
  const W = 520;
  const H = 220;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'simws-svg', role: 'img', 'aria-label': spec.title || 'Scientific gauge' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, rx: 14, fill: '#f8fbff' }));

  // Semicircle live dial gauge for primary output
  const cx = 140;
  const cy = 148;
  const r = 82;
  svg.appendChild(svgEl('path', { d: `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`, fill: 'none', stroke: '#dbeafe', 'stroke-width': 20, 'stroke-linecap': 'round' }));
  const angle = Math.PI - ratio * Math.PI;
  const ax = cx + r * Math.cos(angle);
  const ay = cy - r * Math.sin(angle);
  svg.appendChild(svgEl('path', { d: `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${ax.toFixed(1)} ${ay.toFixed(1)}`, fill: 'none', stroke: '#2563eb', 'stroke-width': 20, 'stroke-linecap': 'round' }));
  svg.appendChild(svgEl('line', { x1: cx, y1: cy, x2: (cx + (r - 18) * Math.cos(angle)).toFixed(1), y2: (cy - (r - 18) * Math.sin(angle)).toFixed(1), stroke: '#0f172a', 'stroke-width': 3.5, 'stroke-linecap': 'round' }));
  svg.appendChild(svgEl('circle', { cx, cy, r: 7, fill: '#0f172a' }));
  if (primaryMeta) {
    svg.appendChild(svgEl('text', { x: cx, y: 180, 'text-anchor': 'middle', 'font-size': 20, 'font-weight': 800, fill: '#1d4ed8' }, `${formatNum(primaryVal, primaryMeta.precision)} ${primaryMeta.unit || ''}`));
    svg.appendChild(svgEl('text', { x: cx, y: 200, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700, fill: '#475569' }, pickLabel(primaryMeta, langCode)));
  }

  // Right side: live bars for all outputs
  const rightX = 258;
  const rightW = W - rightX - 24;
  (spec.outputs || []).slice(0, 4).forEach((out, i) => {
    const val = state.outputs[out.id];
    const barR = computeBarRatio(val, out);
    const y = 30 + i * 44;
    const col = CURVE_PALETTE[i % CURVE_PALETTE.length];
    svg.appendChild(svgEl('text', { x: rightX, y: y + 12, 'font-size': 12, 'font-weight': 700, fill: '#334155' }, pickLabel(out, langCode)));
    svg.appendChild(svgEl('text', { x: rightX + rightW, y: y + 12, 'text-anchor': 'end', 'font-size': 12.5, 'font-weight': 800, fill: col }, `${formatNum(val, out.precision)} ${out.unit || ''}`));
    svg.appendChild(svgEl('rect', { x: rightX, y: y + 18, width: rightW, height: 12, rx: 6, fill: '#e2ebf7' }));
    svg.appendChild(svgEl('rect', { x: rightX, y: y + 18, width: Math.max(val > 0 ? 5 : 0, Math.round(rightW * barR)), height: 12, rx: 6, fill: col }));
  });

  wrap.appendChild(svg);
  return wrap;
}

export function MathSimulationRenderer(spec, executor, opts = {}) {
  if (spec.visualization?.curves?.length) {
    return buildCurveChartSvg(spec, executor, { ...opts, showRoots: true });
  }
  return buildLiveBarsStage(spec, executor, opts.langCode || 'en', spec.title);
}

export function EconomicSimulationRenderer(spec, executor, opts = {}) {
  if (spec.visualization?.curves?.length) {
    return buildCurveChartSvg(spec, executor, { ...opts, showIntersection: true });
  }
  return buildLiveBarsStage(spec, executor, opts.langCode || 'en', spec.title);
}

export function ProcessSimulationRenderer(spec, executor, opts = {}) {
  const langCode = opts.langCode || 'en';
  const state = executor.getState();
  const primaryMeta = spec.outputs.find((o) => o.id === spec.visualization?.primary_output_id) || spec.outputs[0];
  const primaryVal = primaryMeta ? state.outputs[primaryMeta.id] : 0;
  const ratio = primaryMeta ? computeBarRatio(primaryVal, primaryMeta) : 0;

  const wrap = el('div', { className: 'simws-stage-inner' });
  const W = 520;
  const H = 220;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'simws-svg', role: 'img', 'aria-label': spec.title || 'Process simulation' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, rx: 14, fill: '#f0fdf4' }));

  // Simple abstract growth/level vessel reflecting live primary output ratio
  const soilY = 178;
  svg.appendChild(svgEl('rect', { x: 24, y: soilY, width: 156, height: 22, rx: 8, fill: '#b45309', opacity: '0.28' }));
  const stemH = 18 + ratio * 112;
  svg.appendChild(svgEl('line', { x1: 102, y1: soilY, x2: 102, y2: soilY - stemH, stroke: '#15803d', 'stroke-width': 8, 'stroke-linecap': 'round' }));
  const leafSize = 10 + ratio * 22;
  svg.appendChild(svgEl('ellipse', { cx: 102 - leafSize * 0.75, cy: soilY - stemH * 0.65, rx: leafSize, ry: leafSize * 0.5, fill: '#22c55e', transform: `rotate(-25 ${102 - leafSize * 0.75} ${soilY - stemH * 0.65})` }));
  svg.appendChild(svgEl('ellipse', { cx: 102 + leafSize * 0.75, cy: soilY - stemH * 0.78, rx: leafSize, ry: leafSize * 0.5, fill: '#16a34a', transform: `rotate(25 ${102 + leafSize * 0.75} ${soilY - stemH * 0.78})` }));
  svg.appendChild(svgEl('text', { x: 102, y: 30, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 800, fill: '#166534' }, `${Math.round(ratio * 100)}%`));

  // Output meters on right
  const rx = 206;
  const rw = W - rx - 24;
  (spec.outputs || []).slice(0, 4).forEach((out, i) => {
    const val = state.outputs[out.id];
    const barR = computeBarRatio(val, out);
    const y = 30 + i * 44;
    svg.appendChild(svgEl('text', { x: rx, y: y + 12, 'font-size': 12, 'font-weight': 700, fill: '#1e293b' }, pickLabel(out, langCode)));
    svg.appendChild(svgEl('text', { x: rx + rw, y: y + 12, 'text-anchor': 'end', 'font-size': 12.5, 'font-weight': 800, fill: '#0f766e' }, `${formatNum(val, out.precision)} ${out.unit || ''}`));
    svg.appendChild(svgEl('rect', { x: rx, y: y + 18, width: rw, height: 12, rx: 6, fill: '#dcfce7' }));
    svg.appendChild(svgEl('rect', { x: rx, y: y + 18, width: Math.max(val > 0 ? 5 : 0, Math.round(rw * barR)), height: 12, rx: 6, fill: '#0d9488' }));
  });

  wrap.appendChild(svg);
  return wrap;
}

export function GraphSimulationRenderer(spec, executor, opts = {}) {
  if (spec.visualization?.curves?.length) {
    return buildCurveChartSvg(spec, executor, opts);
  }
  return buildLiveBarsStage(spec, executor, opts.langCode || 'en', spec.title);
}

export function ProgrammingSimulationRenderer(spec, executor, opts = {}) {
  const trace = executor.getProgramTrace();
  if (!trace) {
    return buildLiveBarsStage(spec, executor, opts.langCode || 'en', spec.title);
  }

  let stepIdx = Math.max(0, Math.min(trace.steps.length - 1, opts.stepIdx || 0));
  const cur = trace.steps[stepIdx];
  const wrap = el('div', { className: 'simws-stage-inner simws-prog-wrap' });

  // Code box with active line highlighted
  const codeBox = el('div', { className: 'simws-code-box', role: 'region', 'aria-label': 'Code execution trace' });
  trace.lines.forEach((line, idx) => {
    const row = el('div', { className: idx === cur.line ? 'simws-code-line is-active' : 'simws-code-line' });
    row.appendChild(el('span', { className: 'simws-line-no' }, String(idx + 1)));
    row.appendChild(el('code', {}, line));
    codeBox.appendChild(row);
  });
  wrap.appendChild(codeBox);

  // Optional sorted array visual for binary search
  if (Array.isArray(cur.array)) {
    const arrRow = el('div', { className: 'simws-array-row' });
    cur.array.forEach((val, idx) => {
      let cls = 'simws-array-cell';
      if (idx === cur.foundIndex) cls += ' is-found';
      else if (idx === cur.mid) cls += ' is-mid';
      else if (idx < cur.low || idx > cur.high) cls += ' is-dim';
      const cell = el('div', { className: cls });
      cell.appendChild(el('span', { className: 'simws-array-val' }, String(val)));
      cell.appendChild(el('span', { className: 'simws-array-idx' }, `[${idx}]`));
      arrRow.appendChild(cell);
    });
    wrap.appendChild(arrRow);
  }

  // Step message & live variables table
  wrap.appendChild(el('p', { className: 'simws-trace-msg' }, cur.label));
  const varGrid = el('div', { className: 'simws-vars-grid' });
  for (const [k, v] of Object.entries(cur.vars || {})) {
    const chip = el('div', { className: 'simws-var-chip' });
    chip.appendChild(el('span', { className: 'simws-var-k' }, k));
    chip.appendChild(el('span', { className: 'simws-var-v mono' }, String(v)));
    varGrid.appendChild(chip);
  }
  wrap.appendChild(varGrid);

  // Step controls
  const ctrl = el('div', { className: 'simws-trace-controls' });
  const prevBtn = el('button', { type: 'button', className: 'btn btn-quiet' }, 'Prev');
  const playBtn = el(
    'button',
    { type: 'button', className: 'btn btn-teal' },
    opts.isPlaying ? 'Pause' : 'Play',
  );
  const nextBtn = el('button', { type: 'button', className: 'btn btn-primary' }, 'Step');
  const resetTraceBtn = el('button', { type: 'button', className: 'btn btn-quiet' }, 'Restart');
  prevBtn.disabled = stepIdx === 0;
  nextBtn.disabled = stepIdx >= trace.steps.length - 1;
  playBtn.disabled = trace.steps.length <= 1;
  prevBtn.addEventListener('click', () => opts.onStepChange?.(stepIdx - 1));
  playBtn.addEventListener('click', () => opts.onTogglePlay?.(trace.steps.length));
  nextBtn.addEventListener('click', () => opts.onStepChange?.(stepIdx + 1));
  resetTraceBtn.addEventListener('click', () => opts.onStepChange?.(0));
  ctrl.appendChild(prevBtn);
  ctrl.appendChild(playBtn);
  ctrl.appendChild(el('span', { className: 'simws-trace-counter mono' }, `${stepIdx + 1} / ${trace.steps.length}`));
  ctrl.appendChild(nextBtn);
  ctrl.appendChild(resetTraceBtn);
  wrap.appendChild(ctrl);

  return wrap;
}

export function GeneralInteractiveRenderer(spec, executor, opts = {}) {
  if (spec.visualization?.curves?.length) {
    return buildCurveChartSvg(spec, executor, opts);
  }
  return buildLiveBarsStage(spec, executor, opts.langCode || 'en', spec.title);
}

export function renderSimulationVisual(spec, executor, opts = {}) {
  const kind = spec?.visualization?.type || spec?.simulation_type || 'general';
  switch (kind) {
    case 'scientific':
      return ScientificSimulationRenderer(spec, executor, opts);
    case 'math':
      return MathSimulationRenderer(spec, executor, opts);
    case 'programming':
      return ProgrammingSimulationRenderer(spec, executor, opts);
    case 'economic':
      return EconomicSimulationRenderer(spec, executor, opts);
    case 'process':
      return ProcessSimulationRenderer(spec, executor, opts);
    case 'graph':
      return GraphSimulationRenderer(spec, executor, opts);
    default:
      return GeneralInteractiveRenderer(spec, executor, opts);
  }
}
