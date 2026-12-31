/**
 * LabTouch — Reusable Data-Driven Educational Visual Renderers
 * Zero hardcoded subject templates. Pure inline SVG + HTML + safe math evaluator.
 * Supports Tamil & English Unicode labels cleanly without overlap.
 *
 * Renderers:
 *  - DiagramRenderer         (educational_diagram)
 *  - FlowchartRenderer       (flowchart)
 *  - ConceptMapRenderer      (concept_map)
 *  - GraphRenderer           (graph_chart: line, bar, pie, scatter, function)
 *  - TimelineRenderer        (timeline)
 *  - MapRenderer             (map: accurate equirectangular lat/lon projection)
 *  - ComparisonRenderer      (comparison)
 *  - ProcessDiagramRenderer  (process_diagram)
 *  - FallbackRenderer        (when a spec cannot be rendered)
 */

import { compileMathExpression } from '../safe-math.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const PALETTE = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#ea580c', '#059669', '#db2777'];
const FONT_FAMILY = '"Noto Sans Tamil","Plus Jakarta Sans",system-ui,sans-serif';

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function getLocalized(primary, i18n, langCode) {
  if (i18n && typeof i18n === 'object') {
    if (langCode === 'ta' && i18n.ta) return i18n.ta;
    if (langCode === 'en' && i18n.en) return i18n.en;
  }
  return primary || '';
}

function truncate(str, max = 22) {
  const s = String(str || '').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function createBaseSvg(viewW, viewH, title) {
  const svg = svgEl('svg', {
    viewBox: `0 0 ${viewW} ${viewH}`,
    width: viewW,
    height: viewH,
    class: 'vis-svg',
    role: 'img',
    'aria-label': title || 'Educational diagram',
  });
  const defs = svgEl('defs');
  const marker = svgEl('marker', {
    id: 'vis-arrow',
    viewBox: '0 0 10 10',
    refX: 9,
    refY: 5,
    markerWidth: 7,
    markerHeight: 7,
    orient: 'auto-start-reverse',
  });
  marker.appendChild(svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#475569' }));
  defs.appendChild(marker);
  svg.appendChild(defs);
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: viewW, height: viewH, rx: 12, fill: '#f8fbff' }));
  return svg;
}

function bindNodeEvents(g, item, callbacks) {
  g.style.cursor = 'pointer';
  g.setAttribute('tabindex', '0');
  g.setAttribute('role', 'button');
  g.setAttribute('aria-label', item.label || 'Component');
  const fire = (kind) => {
    if (typeof callbacks?.onInspect === 'function') callbacks.onInspect(item, kind);
  };
  g.addEventListener('mouseenter', () => fire('hover'));
  g.addEventListener('click', (e) => {
    e.stopPropagation();
    fire('click');
  });
  g.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fire('click');
    }
  });
}

function nodeColorByType(type) {
  const t = String(type || '').toLowerCase();
  if (t === 'main' || t === 'start') return { fill: '#2563eb', stroke: '#1d4ed8', text: '#ffffff' };
  if (t === 'end' || t === 'output') return { fill: '#0d9488', stroke: '#0f766e', text: '#ffffff' };
  if (t === 'input') return { fill: '#e0f2fe', stroke: '#0284c7', text: '#0c4a6e' };
  if (t === 'decision') return { fill: '#fef3c7', stroke: '#d97706', text: '#78350f' };
  if (t === 'process') return { fill: '#f3e8ff', stroke: '#7c3aed', text: '#4c1d95' };
  return { fill: '#ffffff', stroke: '#3b82f6', text: '#0f172a' };
}

function drawEdge(svg, x1, y1, x2, y2, label, showLabels, dir = 'directed') {
  const attrs = {
    x1: x1.toFixed(1),
    y1: y1.toFixed(1),
    x2: x2.toFixed(1),
    y2: y2.toFixed(1),
    stroke: '#64748b',
    'stroke-width': 2.2,
  };
  if (dir === 'directed' || dir === 'bidirectional') attrs['marker-end'] = 'url(#vis-arrow)';
  if (dir === 'bidirectional') attrs['marker-start'] = 'url(#vis-arrow)';
  svg.appendChild(svgEl('line', attrs));
  if (label && showLabels) {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2 - 6;
    const pill = svgEl('text', {
      x: mx.toFixed(1),
      y: my.toFixed(1),
      'text-anchor': 'middle',
      'font-family': FONT_FAMILY,
      'font-size': 11,
      'font-weight': 600,
      fill: '#334155',
      class: 'vis-label',
    }, truncate(label, 18));
    svg.appendChild(pill);
  }
}

// ---------------- 1. ConceptMapRenderer ----------------
export function ConceptMapRenderer(spec, opts, callbacks) {
  const W = 720;
  const H = 430;
  const svg = createBaseSvg(W, H, getLocalized(spec.title, spec.title_i18n, opts.langCode));
  const comps = spec.components || [];
  if (comps.length === 0) return FallbackRenderer(spec, opts);

  const main = comps.find((c) => c.type === 'main') || comps[0];
  const others = comps.filter((c) => c.id !== main.id);
  const pos = new Map();
  pos.set(main.id, { x: W / 2, y: H / 2 });

  const rx = 245;
  const ry = 148;
  others.forEach((c, i) => {
    const ang = (2 * Math.PI * i) / Math.max(1, others.length) - Math.PI / 2;
    pos.set(c.id, { x: W / 2 + rx * Math.cos(ang), y: H / 2 + ry * Math.sin(ang) });
  });

  (spec.relationships || []).forEach((r) => {
    const a = pos.get(r.from);
    const b = pos.get(r.to);
    if (!a || !b) return;
    drawEdge(svg, a.x, a.y, b.x, b.y, getLocalized(r.label, r.label_i18n, opts.langCode), opts.showLabels, r.direction);
  });

  comps.forEach((c) => {
    const p = pos.get(c.id);
    const isMain = c.id === main.id;
    const col = nodeColorByType(isMain ? 'main' : c.type);
    const label = getLocalized(c.label, c.label_i18n, opts.langCode);
    const g = svgEl('g', { class: `vis-node${opts.activeId === c.id ? ' is-selected' : ''}` });
    const nw = isMain ? 168 : 144;
    const nh = isMain ? 62 : 48;
    g.appendChild(
      svgEl('rect', {
        x: p.x - nw / 2,
        y: p.y - nh / 2,
        width: nw,
        height: nh,
        rx: isMain ? 22 : 14,
        fill: col.fill,
        stroke: opts.activeId === c.id ? '#f59e0b' : col.stroke,
        'stroke-width': opts.activeId === c.id ? 4 : 2.5,
      }),
    );
    if (opts.showLabels) {
      g.appendChild(
        svgEl('text', {
          x: p.x,
          y: p.y + 5,
          'text-anchor': 'middle',
          'font-family': FONT_FAMILY,
          'font-size': isMain ? 14 : 12.5,
          'font-weight': 700,
          fill: col.text,
          class: 'vis-label',
        }, truncate(label, isMain ? 22 : 19)),
      );
    }
    bindNodeEvents(g, { ...c, label }, callbacks);
    svg.appendChild(g);
  });

  return svg;
}

// ---------------- 2. DiagramRenderer (educational_diagram) ----------------
export function DiagramRenderer(spec, opts, callbacks) {
  const comps = spec.components || [];
  if (comps.length === 0) return FallbackRenderer(spec, opts);
  const cols = comps.length <= 4 ? 2 : 3;
  const rows = Math.ceil(comps.length / cols);
  const W = 740;
  const cellH = 112;
  const H = Math.max(300, rows * cellH + 80);
  const svg = createBaseSvg(W, H, getLocalized(spec.title, spec.title_i18n, opts.langCode));

  const pos = new Map();
  const cellW = (W - 80) / cols;
  comps.forEach((c, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    pos.set(c.id, { x: 40 + cellW * col + cellW / 2, y: 65 + cellH * row + cellH / 2 - 12 });
  });

  (spec.relationships || []).forEach((r) => {
    const a = pos.get(r.from);
    const b = pos.get(r.to);
    if (!a || !b) return;
    drawEdge(svg, a.x, a.y, b.x, b.y, getLocalized(r.label, r.label_i18n, opts.langCode), opts.showLabels, r.direction);
  });

  comps.forEach((c) => {
    const p = pos.get(c.id);
    const col = nodeColorByType(c.type);
    const label = getLocalized(c.label, c.label_i18n, opts.langCode);
    const g = svgEl('g', { class: `vis-node${opts.activeId === c.id ? ' is-selected' : ''}` });
    const rw = Math.min(184, cellW - 30);
    const rh = 60;
    g.appendChild(
      svgEl('rect', {
        x: p.x - rw / 2,
        y: p.y - rh / 2,
        width: rw,
        height: rh,
        rx: 14,
        fill: col.fill,
        stroke: opts.activeId === c.id ? '#f59e0b' : col.stroke,
        'stroke-width': opts.activeId === c.id ? 4 : 2.5,
      }),
    );
    if (opts.showLabels) {
      g.appendChild(
        svgEl('text', {
          x: p.x,
          y: p.y + 4,
          'text-anchor': 'middle',
          'font-family': FONT_FAMILY,
          'font-size': 13,
          'font-weight': 700,
          fill: col.text,
          class: 'vis-label',
        }, truncate(label, 21)),
      );
      g.appendChild(
        svgEl('text', {
          x: p.x,
          y: p.y + 21,
          'text-anchor': 'middle',
          'font-family': FONT_FAMILY,
          'font-size': 10,
          'font-weight': 600,
          fill: col.text,
          opacity: 0.78,
        }, c.type),
      );
    }
    bindNodeEvents(g, { ...c, label }, callbacks);
    svg.appendChild(g);
  });

  return svg;
}

// ---------------- 3. FlowchartRenderer ----------------
export function FlowchartRenderer(spec, opts, callbacks) {
  const comps = spec.components || [];
  if (comps.length === 0) return FallbackRenderer(spec, opts);
  const W = 680;
  const stepH = 88;
  const H = Math.max(320, comps.length * stepH + 64);
  const svg = createBaseSvg(W, H, getLocalized(spec.title, spec.title_i18n, opts.langCode));

  const pos = new Map();
  comps.forEach((c, i) => {
    const xOffset = c.type === 'decision' ? 0 : i % 2 === 0 ? 0 : 0;
    pos.set(c.id, { x: W / 2 + xOffset, y: 54 + i * stepH });
  });

  // Edges (curve around if jumping non-adjacent nodes so lines stay clear)
  (spec.relationships || []).forEach((r) => {
    const a = pos.get(r.from);
    const b = pos.get(r.to);
    if (!a || !b) return;
    if (b.y < a.y || Math.abs(b.y - a.y) > stepH + 10) {
      const side = b.y < a.y ? a.x + 190 : a.x - 190;
      const d = `M ${a.x + (b.y < a.y ? 95 : -95)} ${a.y} L ${side} ${a.y} L ${side} ${b.y} L ${b.x + (b.y < a.y ? 95 : -95)} ${b.y}`;
      svg.appendChild(
        svgEl('path', {
          d,
          fill: 'none',
          stroke: '#64748b',
          'stroke-width': 2.2,
          'marker-end': 'url(#vis-arrow)',
        }),
      );
      const lbl = getLocalized(r.label, r.label_i18n, opts.langCode);
      if (lbl && opts.showLabels) {
        svg.appendChild(
          svgEl('text', {
            x: side + (b.y < a.y ? 10 : -10),
            y: (a.y + b.y) / 2,
            'text-anchor': b.y < a.y ? 'start' : 'end',
            'font-family': FONT_FAMILY,
            'font-size': 11.5,
            'font-weight': 700,
            fill: '#475569',
          }, truncate(lbl, 16)),
        );
      }
    } else {
      drawEdge(svg, a.x, a.y + 26, b.x, b.y - 26, getLocalized(r.label, r.label_i18n, opts.langCode), opts.showLabels, r.direction);
    }
  });

  comps.forEach((c, idx) => {
    const p = pos.get(c.id);
    const col = nodeColorByType(c.type);
    const label = getLocalized(c.label, c.label_i18n, opts.langCode);
    const dimmed = opts.highlightStage !== null && opts.highlightStage !== undefined && c.stage !== opts.highlightStage && idx + 1 !== opts.highlightStage;
    const g = svgEl('g', {
      class: `vis-node${opts.activeId === c.id ? ' is-selected' : ''}`,
      opacity: dimmed ? 0.35 : 1,
    });

    if (c.type === 'decision') {
      g.appendChild(
        svgEl('polygon', {
          points: `${p.x},${p.y - 31} ${p.x + 118},${p.y} ${p.x},${p.y + 31} ${p.x - 118},${p.y}`,
          fill: col.fill,
          stroke: opts.activeId === c.id ? '#2563eb' : col.stroke,
          'stroke-width': opts.activeId === c.id ? 4 : 2.5,
        }),
      );
    } else {
      const rx = c.type === 'start' || c.type === 'end' ? 25 : 12;
      g.appendChild(
        svgEl('rect', {
          x: p.x - 112,
          y: p.y - 25,
          width: 224,
          height: 50,
          rx,
          fill: col.fill,
          stroke: opts.activeId === c.id ? '#f59e0b' : col.stroke,
          'stroke-width': opts.activeId === c.id ? 4 : 2.5,
        }),
      );
    }

    if (opts.showLabels) {
      g.appendChild(
        svgEl('text', {
          x: p.x,
          y: p.y + 5,
          'text-anchor': 'middle',
          'font-family': FONT_FAMILY,
          'font-size': 12.5,
          'font-weight': 700,
          fill: col.text,
          class: 'vis-label',
        }, truncate(label, 24)),
      );
    }
    bindNodeEvents(g, { ...c, label }, callbacks);
    svg.appendChild(g);
  });

  return svg;
}

// ---------------- 4. ProcessDiagramRenderer ----------------
export function ProcessDiagramRenderer(spec, opts, callbacks) {
  const comps = spec.components || [];
  if (comps.length === 0) return FallbackRenderer(spec, opts);
  const W = 760;
  const H = comps.length <= 4 ? 260 : 380;
  const svg = createBaseSvg(W, H, getLocalized(spec.title, spec.title_i18n, opts.langCode));

  const isCycle = spec.layout === 'cycle';
  const pos = new Map();

  if (isCycle) {
    const rx = 240;
    const ry = 122;
    comps.forEach((c, i) => {
      const ang = (2 * Math.PI * i) / comps.length - Math.PI / 2;
      pos.set(c.id, { x: W / 2 + rx * Math.cos(ang), y: H / 2 + ry * Math.sin(ang) });
    });
  } else {
    const perRow = comps.length <= 4 ? comps.length : Math.ceil(comps.length / 2);
    const colW = (W - 80) / Math.max(1, perRow);
    comps.forEach((c, i) => {
      const row = Math.floor(i / perRow);
      const colRaw = i % perRow;
      const col = row % 2 === 1 ? perRow - 1 - colRaw : colRaw;
      pos.set(c.id, {
        x: 40 + colW * col + colW / 2,
        y: comps.length <= 4 ? H / 2 : row === 0 ? 115 : 265,
      });
    });
  }

  (spec.relationships || []).forEach((r) => {
    const a = pos.get(r.from);
    const b = pos.get(r.to);
    if (!a || !b) return;
    drawEdge(svg, a.x, a.y, b.x, b.y, getLocalized(r.label, r.label_i18n, opts.langCode), opts.showLabels, r.direction);
  });

  comps.forEach((c, idx) => {
    const p = pos.get(c.id);
    const st = c.stage || idx + 1;
    const col = nodeColorByType(c.type);
    const label = getLocalized(c.label, c.label_i18n, opts.langCode);
    const dimmed = opts.highlightStage !== null && opts.highlightStage !== undefined && st !== opts.highlightStage;
    const g = svgEl('g', {
      class: `vis-node${opts.activeId === c.id ? ' is-selected' : ''}`,
      opacity: dimmed ? 0.35 : 1,
    });
    g.appendChild(
      svgEl('rect', {
        x: p.x - 74,
        y: p.y - 32,
        width: 148,
        height: 64,
        rx: 16,
        fill: col.fill,
        stroke: opts.activeId === c.id ? '#f59e0b' : col.stroke,
        'stroke-width': opts.activeId === c.id ? 4 : 2.5,
      }),
    );
    g.appendChild(svgEl('circle', { cx: p.x - 56, cy: p.y - 24, r: 12, fill: '#f59e0b', stroke: '#fff', 'stroke-width': 2 }));
    g.appendChild(svgEl('text', { x: p.x - 56, y: p.y - 20, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 800, fill: '#fff' }, st));
    if (opts.showLabels) {
      g.appendChild(
        svgEl('text', {
          x: p.x,
          y: p.y + 5,
          'text-anchor': 'middle',
          'font-family': FONT_FAMILY,
          'font-size': 12.5,
          'font-weight': 700,
          fill: col.text,
          class: 'vis-label',
        }, truncate(label, 18)),
      );
    }
    bindNodeEvents(g, { ...c, label }, callbacks);
    svg.appendChild(g);
  });

  return svg;
}

// ---------------- 5. GraphRenderer (exact safe math + data charts) ----------------
export function GraphRenderer(spec, opts, callbacks) {
  const g = spec.graph;
  if (!g || !Array.isArray(g.series) || g.series.length === 0) return FallbackRenderer(spec, opts);
  const W = 720;
  const H = 390;
  const svg = createBaseSvg(W, H, getLocalized(spec.title, spec.title_i18n, opts.langCode));

  // Pie chart
  if (g.kind === 'pie') {
    const pts = g.series[0].points || [];
    const total = pts.reduce((acc, p) => acc + Math.max(0, p.y), 0) || 1;
    const cx = 240;
    const cy = H / 2;
    const r = 128;
    let angle = -Math.PI / 2;
    pts.forEach((p, idx) => {
      const slice = (Math.max(0, p.y) / total) * Math.PI * 2;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      angle += slice;
      const x2 = cx + r * Math.cos(angle);
      const y2 = cy + r * Math.sin(angle);
      const large = slice > Math.PI ? 1 : 0;
      const path = svgEl('path', {
        d: `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`,
        fill: PALETTE[idx % PALETTE.length],
        stroke: '#fff',
        'stroke-width': 2.5,
      });
      bindNodeEvents(path, { id: `pie_${idx}`, label: p.label || `Slice ${idx + 1}`, type: 'data', description: `${p.y} (${((p.y / total) * 100).toFixed(1)}%)` }, callbacks);
      svg.appendChild(path);
      if (opts.showLabels) {
        svg.appendChild(svgEl('rect', { x: 420, y: 78 + idx * 30, width: 14, height: 14, rx: 4, fill: PALETTE[idx % PALETTE.length] }));
        svg.appendChild(svgEl('text', { x: 444, y: 90 + idx * 30, 'font-family': FONT_FAMILY, 'font-size': 13, 'font-weight': 600, fill: '#0f172a' }, `${p.label || p.x}: ${p.y} (${Math.round((p.y / total) * 100)}%)`));
      }
    });
    return svg;
  }

  // Evaluate function series safely without eval()
  const resolvedSeries = g.series.map((s, si) => {
    const color = s.color || PALETTE[si % PALETTE.length];
    const sKind = s.kind || g.kind;
    let pts = Array.isArray(s.points) ? s.points.slice() : [];
    if (s.function_expr) {
      const fn = compileMathExpression(s.function_expr);
      if (fn) {
        const xmin = g.x_min ?? -10;
        const xmax = g.x_max ?? 10;
        const samples = 80;
        pts = [];
        for (let i = 0; i <= samples; i++) {
          const xv = xmin + ((xmax - xmin) * i) / samples;
          const yv = fn(xv);
          if (Number.isFinite(yv)) pts.push({ x: xv, y: yv });
        }
      }
    }
    return { ...s, color, sKind, pts };
  });

  const allPts = resolvedSeries.flatMap((s) => s.pts);
  if (allPts.length === 0) return FallbackRenderer(spec, opts);

  const xmin = g.x_min ?? Math.min(...allPts.map((p) => p.x));
  const xmax = g.x_max ?? Math.max(...allPts.map((p) => p.x));
  const rawYMin = g.y_min ?? Math.min(...allPts.map((p) => p.y), g.kind === 'bar' ? 0 : Infinity);
  const rawYMax = g.y_max ?? Math.max(...allPts.map((p) => p.y));
  const yPad = (rawYMax - rawYMin || 1) * 0.1;
  const ymin = g.y_min ?? (g.kind === 'bar' ? 0 : rawYMin - yPad);
  const ymax = g.y_max ?? rawYMax + yPad;

  const gx = 78;
  const gy = 40;
  const gw = 590;
  const gh = 285;
  const tx = (v) => gx + ((v - xmin) / (xmax - xmin || 1)) * gw;
  const ty = (v) => gy + gh - ((v - ymin) / (ymax - ymin || 1)) * gh;

  // Grid & ticks
  for (let i = 0; i <= 4; i++) {
    const yv = ymin + ((ymax - ymin) * i) / 4;
    const xv = xmin + ((xmax - xmin) * i) / 4;
    svg.appendChild(svgEl('line', { x1: gx, y1: ty(yv), x2: gx + gw, y2: ty(yv), stroke: '#e2e8f0', 'stroke-width': 1 }));
    svg.appendChild(svgEl('line', { x1: tx(xv), y1: gy, x2: tx(xv), y2: gy + gh, stroke: '#e2e8f0', 'stroke-width': 1 }));
    svg.appendChild(svgEl('text', { x: gx - 10, y: ty(yv) + 4, 'text-anchor': 'end', 'font-family': 'monospace', 'font-size': 11, fill: '#475569' }, Number(yv.toFixed(1))));
    svg.appendChild(svgEl('text', { x: tx(xv), y: gy + gh + 18, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 11, fill: '#475569' }, Number(xv.toFixed(1))));
  }

  // Highlight zero axes when inside domain
  if (ymin < 0 && ymax > 0) {
    svg.appendChild(svgEl('line', { x1: gx, y1: ty(0), x2: gx + gw, y2: ty(0), stroke: '#64748b', 'stroke-width': 1.8 }));
  }
  if (xmin < 0 && xmax > 0) {
    svg.appendChild(svgEl('line', { x1: tx(0), y1: gy, x2: tx(0), y2: gy + gh, stroke: '#64748b', 'stroke-width': 1.8 }));
  }

  // Frame axes
  svg.appendChild(svgEl('line', { x1: gx, y1: gy, x2: gx, y2: gy + gh, stroke: '#334155', 'stroke-width': 2 }));
  svg.appendChild(svgEl('line', { x1: gx, y1: gy + gh, x2: gx + gw, y2: gy + gh, stroke: '#334155', 'stroke-width': 2 }));

  // Plot series
  resolvedSeries.forEach((s, si) => {
    const sLabel = getLocalized(s.label, s.label_i18n, opts.langCode);
    if (s.sKind === 'bar') {
      const bw = Math.max(16, (gw / Math.max(1, s.pts.length)) * 0.6);
      s.pts.forEach((p, pi) => {
        const cx = gx + ((pi + 0.5) / s.pts.length) * gw;
        const rect = svgEl('rect', {
          x: cx - bw / 2,
          y: ty(p.y),
          width: bw,
          height: Math.max(1, gy + gh - ty(p.y)),
          rx: 5,
          fill: s.color,
        });
        bindNodeEvents(rect, { id: `${s.id}_${pi}`, label: p.label || `${p.x}`, type: 'bar', description: `${g.y_label}: ${p.y}` }, callbacks);
        svg.appendChild(rect);
      });
    } else if (s.sKind === 'scatter') {
      s.pts.forEach((p, pi) => {
        const dot = svgEl('circle', { cx: tx(p.x), cy: ty(p.y), r: 6.5, fill: s.color, stroke: '#fff', 'stroke-width': 2 });
        bindNodeEvents(dot, { id: `${s.id}_${pi}`, label: p.label || `(${p.x}, ${p.y})`, type: 'point', description: `${g.x_label}=${p.x}, ${g.y_label}=${p.y}` }, callbacks);
        svg.appendChild(dot);
      });
    } else {
      const polyPts = s.pts.map((p) => `${tx(p.x).toFixed(1)},${ty(p.y).toFixed(1)}`).join(' ');
      svg.appendChild(svgEl('polyline', { points: polyPts, fill: 'none', stroke: s.color, 'stroke-width': 3.2 }));
    }

    // Legend item
    svg.appendChild(svgEl('rect', { x: gx + si * 190, y: 14, width: 16, height: 5, rx: 2, fill: s.color }));
    svg.appendChild(svgEl('text', { x: gx + si * 190 + 22, y: 21, 'font-family': FONT_FAMILY, 'font-size': 12, 'font-weight': 700, fill: s.color }, truncate(sLabel, 24)));
  });

  // Annotations
  (g.annotations || []).forEach((a) => {
    svg.appendChild(svgEl('circle', { cx: tx(a.x), cy: ty(a.y), r: 6.5, fill: '#f59e0b', stroke: '#fff', 'stroke-width': 2 }));
    if (opts.showLabels) {
      svg.appendChild(svgEl('text', { x: tx(a.x), y: ty(a.y) - 10, 'text-anchor': 'middle', 'font-family': FONT_FAMILY, 'font-size': 12, 'font-weight': 700, fill: '#92400e' }, a.label));
    }
  });

  svg.appendChild(svgEl('text', { x: gx + gw / 2, y: gy + gh + 44, 'text-anchor': 'middle', 'font-family': FONT_FAMILY, 'font-size': 13, 'font-weight': 700, fill: '#334155' }, g.x_label));
  svg.appendChild(svgEl('text', { x: 20, y: gy + gh / 2, 'text-anchor': 'middle', 'font-family': FONT_FAMILY, 'font-size': 13, 'font-weight': 700, fill: '#334155', transform: `rotate(-90 20 ${gy + gh / 2})` }, g.y_label));

  return svg;
}

// ---------------- 6. TimelineRenderer ----------------
export function TimelineRenderer(spec, opts, callbacks) {
  const events = spec.timeline_events || [];
  if (events.length === 0) return FallbackRenderer(spec, opts);
  const W = Math.max(720, events.length * 145);
  const H = 290;
  const svg = createBaseSvg(W, H, getLocalized(spec.title, spec.title_i18n, opts.langCode));

  svg.appendChild(svgEl('line', { x1: 60, y1: 145, x2: W - 60, y2: 145, stroke: '#94a3b8', 'stroke-width': 5, 'stroke-linecap': 'round' }));
  const step = events.length > 1 ? (W - 120) / (events.length - 1) : 0;

  events.forEach((ev, i) => {
    const x = 60 + i * step;
    const above = i % 2 === 0;
    const title = getLocalized(ev.title, ev.title_i18n, opts.langCode);
    const dimmed = opts.highlightStage !== null && opts.highlightStage !== undefined && i + 1 !== opts.highlightStage;
    const g = svgEl('g', { class: 'vis-node', opacity: dimmed ? 0.35 : 1 });
    g.appendChild(svgEl('line', { x1: x, y1: 145, x2: x, y2: above ? 95 : 195, stroke: '#d97706', 'stroke-width': 2 }));
    g.appendChild(svgEl('circle', { cx: x, cy: 145, r: 12, fill: opts.activeId === ev.id ? '#2563eb' : '#d97706', stroke: '#fff', 'stroke-width': 3 }));
    if (opts.showLabels) {
      g.appendChild(svgEl('text', { x, y: above ? 64 : 220, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 13.5, 'font-weight': 800, fill: '#92400e' }, ev.date_label));
      g.appendChild(svgEl('text', { x, y: above ? 84 : 240, 'text-anchor': 'middle', 'font-family': FONT_FAMILY, 'font-size': 12, 'font-weight': 700, fill: '#0f172a' }, truncate(title, 20)));
    }
    bindNodeEvents(g, { id: ev.id, label: `${ev.date_label}: ${title}`, type: 'milestone', description: ev.description }, callbacks);
    svg.appendChild(g);
  });

  return svg;
}

// ---------------- 7. MapRenderer (Equirectangular Lat/Lon Projection) ----------------
export function MapRenderer(spec, opts, callbacks) {
  const md = spec.map_data;
  if (!md || !Array.isArray(md.markers) || md.markers.length === 0) return FallbackRenderer(spec, opts);
  const W = 740;
  const H = 380;
  const svg = createBaseSvg(W, H, getLocalized(spec.title, spec.title_i18n, opts.langCode));

  const bounds =
    md.region === 'india'
      ? { minLat: 5, maxLat: 38, minLon: 65, maxLon: 100 }
      : { minLat: -70, maxLat: 80, minLon: -180, maxLon: 180 };

  const px = (lon) => 40 + ((lon - bounds.minLon) / (bounds.maxLon - bounds.minLon)) * (W - 80);
  const py = (lat) => 34 + ((bounds.maxLat - lat) / (bounds.maxLat - bounds.minLat)) * (H - 76);

  // Graticule grid
  svg.appendChild(svgEl('rect', { x: 40, y: 34, width: W - 80, height: H - 76, rx: 10, fill: '#e0f2fe', stroke: '#38bdf8', 'stroke-width': 2 }));
  if (md.region === 'world') {
    [-120, -60, 0, 60, 120].forEach((lon) => {
      svg.appendChild(svgEl('line', { x1: px(lon), y1: 34, x2: px(lon), y2: H - 42, stroke: '#bae6fd', 'stroke-width': 1 }));
      svg.appendChild(svgEl('text', { x: px(lon), y: H - 24, 'text-anchor': 'middle', 'font-family': 'monospace', 'font-size': 10, fill: '#0369a1' }, `${lon}°`));
    });
    [-30, 0, 30, 60].forEach((lat) => {
      svg.appendChild(svgEl('line', { x1: 40, y1: py(lat), x2: W - 40, y2: py(lat), stroke: lat === 0 ? '#0284c7' : '#bae6fd', 'stroke-width': lat === 0 ? 1.8 : 1, 'stroke-dasharray': lat === 0 ? '5 4' : null }));
      svg.appendChild(svgEl('text', { x: 34, y: py(lat) + 4, 'text-anchor': 'end', 'font-family': 'monospace', 'font-size': 10, fill: '#0369a1' }, `${lat}°`));
    });
    // Simplified continental reference polygons (approximate silhouettes for spatial orientation)
    const continents = [
      'M 120 90 L 210 80 L 245 145 L 185 180 L 145 155 Z', // N America
      'M 215 190 L 265 200 L 275 265 L 240 315 L 215 245 Z', // S America
      'M 355 82 L 420 75 L 430 130 L 360 135 Z', // Europe
      'M 350 140 L 430 142 L 445 225 L 400 280 L 365 215 Z', // Africa
      'M 425 80 L 580 85 L 610 155 L 530 185 L 460 175 Z', // Asia
      'M 575 230 L 645 235 L 640 280 L 580 278 Z', // Australia
    ];
    continents.forEach((d) => svg.appendChild(svgEl('path', { d, fill: '#bbf7d0', stroke: '#15803d', 'stroke-width': 1, opacity: 0.7 })));
  }

  const mMap = new Map();
  md.markers.forEach((m) => mMap.set(m.id, { x: px(m.lon), y: py(m.lat), m }));

  (md.routes || []).forEach((rt) => {
    const a = mMap.get(rt.from_id);
    const b = mMap.get(rt.to_id);
    if (a && b) drawEdge(svg, a.x, a.y, b.x, b.y, rt.label, opts.showLabels, 'directed');
  });

  md.markers.forEach((mk) => {
    const p = mMap.get(mk.id);
    const label = getLocalized(mk.label, mk.label_i18n, opts.langCode);
    const g = svgEl('g', { class: 'vis-node' });
    g.appendChild(svgEl('circle', { cx: p.x, cy: p.y, r: 9, fill: opts.activeId === mk.id ? '#2563eb' : '#ea580c', stroke: '#fff', 'stroke-width': 2.5 }));
    if (opts.showLabels) {
      g.appendChild(svgEl('text', { x: p.x + 12, y: p.y + 4, 'font-family': FONT_FAMILY, 'font-size': 12, 'font-weight': 700, fill: '#0f172a' }, truncate(label, 20)));
    }
    bindNodeEvents(g, { id: mk.id, label, type: `${mk.lat.toFixed(1)}°, ${mk.lon.toFixed(1)}°`, description: mk.description }, callbacks);
    svg.appendChild(g);
  });

  return svg;
}

// ---------------- 8. ComparisonRenderer (HTML table layout) ----------------
export function ComparisonRenderer(spec, opts) {
  const cd = spec.comparison_data;
  if (!cd || !Array.isArray(cd.rows) || cd.rows.length === 0) return FallbackRenderer(spec, opts);
  const wrap = document.createElement('div');
  wrap.className = 'exp-table-wrap vis-comparison-wrap';
  const table = document.createElement('table');
  table.className = 'exp-table vis-comparison-table';
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  ['Aspect', cd.left_title, cd.right_title].forEach((h) => {
    const th = document.createElement('th');
    th.textContent = h;
    hr.appendChild(th);
  });
  thead.appendChild(hr);
  const tbody = document.createElement('tbody');
  cd.rows.forEach((row) => {
    const tr = document.createElement('tr');
    [row.criterion, row.left, row.right].forEach((cell) => {
      const td = document.createElement('td');
      td.textContent = cell;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.append(thead, tbody);
  wrap.appendChild(table);
  return wrap;
}

// ---------------- FallbackRenderer ----------------
export function FallbackRenderer(spec) {
  const box = document.createElement('div');
  box.className = 'info-box';
  box.textContent = `Visual "${spec?.title || 'Diagram'}" could not be drawn in this layout. Review its description and accuracy notes below.`;
  return box;
}

export function renderVisualByType(spec, opts, callbacks) {
  switch (spec?.visual_type) {
    case 'educational_diagram':
      return DiagramRenderer(spec, opts, callbacks);
    case 'flowchart':
      return FlowchartRenderer(spec, opts, callbacks);
    case 'concept_map':
      return ConceptMapRenderer(spec, opts, callbacks);
    case 'graph_chart':
      return GraphRenderer(spec, opts, callbacks);
    case 'timeline':
      return TimelineRenderer(spec, opts, callbacks);
    case 'map':
      return MapRenderer(spec, opts, callbacks);
    case 'comparison':
      return ComparisonRenderer(spec, opts, callbacks);
    case 'process_diagram':
      return ProcessDiagramRenderer(spec, opts, callbacks);
    default:
      return FallbackRenderer(spec, opts);
  }
}
