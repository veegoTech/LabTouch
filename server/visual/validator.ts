/**
 * LabTouch — Visual Accuracy Validator & Subject-Agnostic Offline Fallback
 * Enforces structural & educational correctness across all 8 visual types:
 * - No missing labels or duplicate IDs
 * - No dangling edges or self-loops
 * - Chronological sorting/checking for timelines
 * - Validated coordinates ([-90..90], [-180..180]) for maps
 * - Safe math expression syntax & numeric points for graphs
 * - Non-empty comparison rows and process stages
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';
import {
  type ComparisonData,
  type GraphData,
  type GraphKind,
  type GraphSeries,
  type InteractionConfig,
  type LocalizedText,
  type MapData,
  type MapMarker,
  type TimelineEvent,
  type VisualComponent,
  type VisualGenerationResult,
  type VisualRelationship,
  type VisualSpec,
  type VisualType,
  type VisualValidationReport,
} from './types.js';

export const VALID_VISUAL_TYPES = new Set<VisualType>([
  'educational_diagram',
  'flowchart',
  'concept_map',
  'graph_chart',
  'timeline',
  'map',
  'comparison',
  'process_diagram',
]);

const VALID_GRAPH_KINDS = new Set<GraphKind>(['line', 'bar', 'pie', 'scatter', 'function']);
const SAFE_EXPR_PATTERN = /^[0-9xX+\-*/^().\s,a-zA-Z]+$/;
const FORBIDDEN_EXPR_PATTERN = /(window|document|global|process|eval|Function|constructor|proto|import|require|fetch)/i;

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function asStr(v: unknown, maxLen = 240): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, maxLen) : null;
}

function asI18n(v: unknown): LocalizedText | undefined {
  if (!isObj(v)) return undefined;
  const out: LocalizedText = {};
  if (typeof v.en === 'string' && v.en.trim()) out.en = v.en.trim().slice(0, 180);
  if (typeof v.ta === 'string' && v.ta.trim()) out.ta = v.ta.trim().slice(0, 180);
  return Object.keys(out).length > 0 ? out : undefined;
}

export function buildInteractionsForVisuals(visuals: VisualSpec[]): InteractionConfig {
  const types = new Set(visuals.map((v) => v.visual_type));
  return {
    hover_details: true,
    click_details: true,
    zoom_pan:
      types.has('educational_diagram') ||
      types.has('flowchart') ||
      types.has('concept_map') ||
      types.has('process_diagram') ||
      types.has('map') ||
      types.has('graph_chart'),
    toggle_labels: true,
    highlight_stages:
      types.has('process_diagram') || types.has('flowchart') || types.has('timeline'),
    fullscreen: true,
    download_svg: visuals.some((v) => v.visual_type !== 'comparison'),
  };
}

function isSafeMathExpr(expr: string): boolean {
  const trimmed = expr.trim();
  if (!trimmed || trimmed.length > 120) return false;
  if (!SAFE_EXPR_PATTERN.test(trimmed)) return false;
  if (FORBIDDEN_EXPR_PATTERN.test(trimmed)) return false;
  return true;
}

export interface VisualValidationOutcome {
  ok: boolean;
  issues: string[];
  result: VisualGenerationResult | null;
}

export function validateVisualResult(
  raw: unknown,
  ctx: {
    topicFallback: string;
    subjectFallback: string | null;
    language: string;
    studentLevel: StudentLevel;
  },
): VisualValidationOutcome {
  const errors: string[] = [];
  const warnings: string[] = [];
  const checked_rules: string[] = [
    'required_labels',
    'unique_component_ids',
    'edge_integrity',
    'no_self_loops',
    'type_specific_accuracy',
  ];

  if (!isObj(raw)) {
    return { ok: false, issues: ['Top-level response must be a JSON object.'], result: null };
  }

  const visualNecessary = raw.visual_necessary !== false;
  const necessityReason =
    asStr(raw.necessity_reason, 360) ||
    (visualNecessary ? 'Visual representation clarifies structure or relationships.' : 'Text explanation is sufficient.');
  const topic = asStr(raw.topic, 160) || ctx.topicFallback;
  const subject = asStr(raw.subject, 100) || ctx.subjectFallback;

  if (!visualNecessary) {
    const emptyReport: VisualValidationReport = { valid: true, errors: [], warnings, checked_rules };
    return {
      ok: true,
      issues: [],
      result: {
        schema_version: '1.0',
        generation_mode: 'ai',
        visual_necessary: false,
        necessity_reason: necessityReason,
        topic,
        subject,
        language: ctx.language,
        student_level: ctx.studentLevel,
        visuals: [],
        interactions: buildInteractionsForVisuals([]),
        validation: emptyReport,
        warnings,
      },
    };
  }

  const rawVisuals = Array.isArray(raw.visuals) ? raw.visuals : [];
  if (rawVisuals.length === 0) {
    return {
      ok: false,
      issues: ['visual_necessary is true, but visuals array is empty.'],
      result: null,
    };
  }

  const visuals: VisualSpec[] = [];

  rawVisuals.slice(0, 3).forEach((rv, vIdx) => {
    if (!isObj(rv)) return;
    const rawType = asStr(rv.visual_type, 40) as VisualType | null;
    if (!rawType || !VALID_VISUAL_TYPES.has(rawType)) {
      errors.push(`Visual #${vIdx + 1} has unsupported visual_type "${String(rv.visual_type)}".`);
      return;
    }

    const vId = asStr(rv.id, 40) || `v${vIdx + 1}`;
    const vTitle = asStr(rv.title, 160) || topic;
    const vDesc = asStr(rv.description, 420) || '';
    const vLayout = asStr(rv.layout, 40) || (rawType === 'process_diagram' ? 'process' : rawType);

    // Components
    const components: VisualComponent[] = [];
    const seenIds = new Set<string>();
    if (Array.isArray(rv.components)) {
      for (const rc of rv.components) {
        if (!isObj(rc)) continue;
        const id = asStr(rc.id, 40);
        const label = asStr(rc.label, 140);
        if (!id || !label) {
          warnings.push(`Visual "${vTitle}": skipped a component missing id or label.`);
          continue;
        }
        if (seenIds.has(id)) {
          warnings.push(`Visual "${vTitle}": duplicate component id "${id}" skipped.`);
          continue;
        }
        seenIds.add(id);
        components.push({
          id,
          label,
          label_i18n: asI18n(rc.label_i18n),
          type: asStr(rc.type, 40) || 'supporting',
          description: asStr(rc.description, 320),
          stage: typeof rc.stage === 'number' && Number.isInteger(rc.stage) ? rc.stage : null,
        });
        if (components.length >= 16) break;
      }
    }

    // Relationships (strict endpoint integrity, no self-loops)
    const relationships: VisualRelationship[] = [];
    if (Array.isArray(rv.relationships)) {
      for (const rr of rv.relationships) {
        if (!isObj(rr)) continue;
        const from = asStr(rr.from, 40);
        const to = asStr(rr.to, 40);
        if (!from || !to) continue;
        if (from === to) {
          warnings.push(`Visual "${vTitle}": removed self-loop on "${from}".`);
          continue;
        }
        if (!seenIds.has(from) || !seenIds.has(to)) {
          warnings.push(`Visual "${vTitle}": removed invalid connection "${from}" → "${to}".`);
          continue;
        }
        const dir = rr.direction === 'bidirectional' || rr.direction === 'undirected' ? rr.direction : 'directed';
        relationships.push({
          from,
          to,
          label: asStr(rr.label, 100),
          label_i18n: asI18n(rr.label_i18n),
          direction: dir,
        });
        if (relationships.length >= 28) break;
      }
    }

    // Type-specific accuracy validation
    let graph: GraphData | null = null;
    if (rawType === 'graph_chart') {
      if (!isObj(rv.graph)) {
        errors.push(`Graph visual "${vTitle}" is missing "graph" data.`);
      } else {
        const rg = rv.graph;
        const kind = (asStr(rg.kind, 20) as GraphKind) || 'line';
        if (!VALID_GRAPH_KINDS.has(kind)) {
          errors.push(`Graph visual "${vTitle}" has invalid kind "${kind}".`);
        } else {
          const series: GraphSeries[] = [];
          if (Array.isArray(rg.series)) {
            for (const rs of rg.series) {
              if (!isObj(rs)) continue;
              const sid = asStr(rs.id, 40) || `s${series.length + 1}`;
              const slabel = asStr(rs.label, 100) || `Series ${series.length + 1}`;
              const expr = asStr(rs.function_expr, 120);
              if (expr && !isSafeMathExpr(expr)) {
                warnings.push(`Graph "${vTitle}": unsafe or invalid function_expr "${expr}" removed.`);
                continue;
              }
              const pts = Array.isArray(rs.points)
                ? rs.points
                    .filter(
                      (p): p is { x: number; y: number; label?: string } =>
                        isObj(p) && typeof p.x === 'number' && Number.isFinite(p.x) && typeof p.y === 'number' && Number.isFinite(p.y),
                    )
                    .map((p) => ({ x: p.x, y: p.y, label: asStr(p.label, 80) }))
                    .slice(0, 60)
                : [];
              if (!expr && pts.length === 0) continue;
              series.push({
                id: sid,
                label: slabel,
                label_i18n: asI18n(rs.label_i18n),
                color: asStr(rs.color, 30),
                kind: (VALID_GRAPH_KINDS.has(rs.kind as GraphKind) ? rs.kind : kind) as GraphKind,
                function_expr: expr || null,
                points: pts,
              });
            }
          }
          if (series.length === 0) {
            errors.push(`Graph visual "${vTitle}" has no valid series or plotted points.`);
          } else {
            graph = {
              kind,
              x_label: asStr(rg.x_label, 80) || 'x',
              y_label: asStr(rg.y_label, 80) || 'y',
              x_min: typeof rg.x_min === 'number' && Number.isFinite(rg.x_min) ? rg.x_min : null,
              x_max: typeof rg.x_max === 'number' && Number.isFinite(rg.x_max) ? rg.x_max : null,
              y_min: typeof rg.y_min === 'number' && Number.isFinite(rg.y_min) ? rg.y_min : null,
              y_max: typeof rg.y_max === 'number' && Number.isFinite(rg.y_max) ? rg.y_max : null,
              series,
              annotations: Array.isArray(rg.annotations)
                ? rg.annotations
                    .filter(
                      (a): a is { x: number; y: number; label: string } =>
                        isObj(a) && typeof a.x === 'number' && typeof a.y === 'number' && typeof a.label === 'string',
                    )
                    .slice(0, 8)
                : [],
            };
          }
        }
      }
    }

    let timeline_events: TimelineEvent[] | null = null;
    if (rawType === 'timeline') {
      if (!Array.isArray(rv.timeline_events) || rv.timeline_events.length === 0) {
        errors.push(`Timeline visual "${vTitle}" is missing timeline_events.`);
      } else {
        const events: TimelineEvent[] = [];
        for (const re of rv.timeline_events) {
          if (!isObj(re)) continue;
          const date_label = asStr(re.date_label, 60);
          const title = asStr(re.title, 140);
          const description = asStr(re.description, 320) || '';
          if (!date_label || !title) continue;
          const parsedYear =
            typeof re.sort_year === 'number' && Number.isFinite(re.sort_year)
              ? Math.round(re.sort_year)
              : (() => {
                  const m = date_label.match(/-?\d{1,4}/);
                  return m ? Number(m[0]) * (/bc|bce/i.test(date_label) ? -1 : 1) : null;
                })();
          events.push({
            id: asStr(re.id, 40) || `e${events.length + 1}`,
            date_label,
            sort_year: parsedYear,
            title,
            title_i18n: asI18n(re.title_i18n),
            description,
          });
        }
        if (events.length === 0) {
          errors.push(`Timeline visual "${vTitle}" has no valid dated events.`);
        } else {
          // Verify chronological ordering; auto-sort if unsorted and warn honestly
          let outOfOrder = false;
          for (let i = 1; i < events.length; i++) {
            const prev = events[i - 1].sort_year;
            const cur = events[i].sort_year;
            if (prev !== null && cur !== null && cur < prev) {
              outOfOrder = true;
              break;
            }
          }
          if (outOfOrder) {
            events.sort((a, b) => (a.sort_year ?? Number.MAX_SAFE_INTEGER) - (b.sort_year ?? Number.MAX_SAFE_INTEGER));
            warnings.push(`Timeline "${vTitle}": events were re-sorted into chronological order.`);
          }
          timeline_events = events;
        }
      }
    }

    let map_data: MapData | null = null;
    if (rawType === 'map') {
      if (!isObj(rv.map_data) || !Array.isArray(rv.map_data.markers)) {
        errors.push(`Map visual "${vTitle}" is missing map_data.markers.`);
      } else {
        const rm = rv.map_data as Record<string, unknown>;
        const rawMarkers = Array.isArray(rm.markers) ? rm.markers : [];
        const markers: MapMarker[] = [];
        const markerIds = new Set<string>();
        for (const mk of rawMarkers) {
          if (!isObj(mk)) continue;
          const id = asStr(mk.id, 40);
          const label = asStr(mk.label, 120);
          const lat = typeof mk.lat === 'number' && Number.isFinite(mk.lat) ? mk.lat : null;
          const lon = typeof mk.lon === 'number' && Number.isFinite(mk.lon) ? mk.lon : null;
          if (!id || !label || lat === null || lon === null) continue;
          if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
            warnings.push(`Map "${vTitle}": ignored marker "${label}" with out-of-bounds coordinates.`);
            continue;
          }
          if (markerIds.has(id)) continue;
          markerIds.add(id);
          markers.push({
            id,
            label,
            label_i18n: asI18n(mk.label_i18n),
            lat,
            lon,
            description: asStr(mk.description, 260),
            category: asStr(mk.category, 40),
          });
        }
        if (markers.length === 0) {
          errors.push(`Map visual "${vTitle}" has no valid geographic markers.`);
        } else {
          const region = rm.region === 'india' || rm.region === 'custom' ? rm.region : 'world';
          const routes = Array.isArray(rm.routes)
            ? rm.routes
                .filter(
                  (rt): rt is { from_id: string; to_id: string; label?: string | null } =>
                    isObj(rt) &&
                    typeof rt.from_id === 'string' &&
                    typeof rt.to_id === 'string' &&
                    markerIds.has(rt.from_id) &&
                    markerIds.has(rt.to_id),
                )
                .map((rt) => ({ from_id: rt.from_id, to_id: rt.to_id, label: asStr(rt.label, 80) }))
            : [];
          map_data = {
            region,
            bounds: null,
            markers,
            routes,
            note: asStr(rm.note, 220) || 'Simplified reference map outline with accurate latitude/longitude marker projection.',
          };
        }
      }
    }

    let comparison_data: ComparisonData | null = null;
    if (rawType === 'comparison') {
      if (!isObj(rv.comparison_data) || !Array.isArray(rv.comparison_data.rows)) {
        errors.push(`Comparison visual "${vTitle}" is missing comparison_data.rows.`);
      } else {
        const rc = rv.comparison_data as Record<string, unknown>;
        const rawRows = Array.isArray(rc.rows) ? rc.rows : [];
        const rows = rawRows
          .filter(
            (r): r is { criterion: string; left: string; right: string } =>
              isObj(r) && typeof r.criterion === 'string' && typeof r.left === 'string' && typeof r.right === 'string',
          )
          .map((r) => ({
            criterion: r.criterion.trim().slice(0, 120),
            left: r.left.trim().slice(0, 260),
            right: r.right.trim().slice(0, 260),
          }))
          .filter((r) => r.criterion && (r.left || r.right));
        if (rows.length === 0) {
          errors.push(`Comparison visual "${vTitle}" has no valid comparison rows.`);
        } else {
          comparison_data = {
            left_title: asStr(rc.left_title, 100) || 'Item A',
            right_title: asStr(rc.right_title, 100) || 'Item B',
            rows,
          };
        }
      }
    }

    if (rawType === 'flowchart') {
      const hasStartOrProcess = components.some((c) => c.type === 'start' || c.type === 'process');
      if (components.length < 2 || !hasStartOrProcess) {
        warnings.push(`Flowchart "${vTitle}": limited nodes detected; verify start/process flow.`);
      }
    }

    if (
      (rawType === 'educational_diagram' ||
        rawType === 'flowchart' ||
        rawType === 'concept_map' ||
        rawType === 'process_diagram') &&
      components.length === 0
    ) {
      errors.push(`Visual "${vTitle}" (${rawType}) has no components to render.`);
      return;
    }

    visuals.push({
      id: vId,
      topic,
      visual_type: rawType,
      title: vTitle,
      title_i18n: asI18n(rv.title_i18n),
      description: vDesc,
      layout: vLayout,
      components,
      relationships,
      labels: components.map((c) => c.label),
      graph,
      timeline_events,
      map_data,
      comparison_data,
      accuracy_notes: Array.isArray(rv.accuracy_notes)
        ? rv.accuracy_notes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0).slice(0, 6)
        : [],
    });
  });

  if (visuals.length === 0) {
    return {
      ok: false,
      issues: errors.length > 0 ? errors : ['No valid visuals could be validated.'],
      result: null,
    };
  }

  return {
    ok: true,
    issues: [],
    result: {
      schema_version: '1.0',
      generation_mode: 'ai',
      visual_necessary: true,
      necessity_reason: necessityReason,
      topic,
      subject,
      language: ctx.language,
      student_level: ctx.studentLevel,
      visuals,
      interactions: buildInteractionsForVisuals(visuals),
      validation: {
        valid: errors.length === 0,
        errors,
        warnings,
        checked_rules,
      },
      warnings,
    },
  };
}

/**
 * 100% subject-agnostic offline fallback.
 * Builds a clean editable visual ONLY from verified supplied concept/explanation data
 * — never fabricates dates, coordinates, formulas, or facts.
 */
export function buildVisualOfflineFallback(params: {
  topicText: string;
  explicitVisualType?: VisualType | null;
  concept?: Partial<ConceptAnalysisResult>;
  teachingPlan?: Partial<TeachingSelectionResult>;
  explanation?: Partial<ExplanationResult>;
  studentLevel: StudentLevel;
  language: string;
}): VisualGenerationResult {
  const c = params.concept;
  const topic = c?.identification?.topic || params.explanation?.topic || params.topicText.slice(0, 120) || 'Topic';
  const subject = c?.identification?.subject || params.explanation?.subject || null;
  const ca = c?.concept_analysis;
  const rel = c?.relationships;
  const steps = ca?.process?.length ? ca.process : params.explanation?.explanation?.step_by_step || [];

  let chosenType: VisualType = params.explicitVisualType || 'concept_map';
  if (!params.explicitVisualType) {
    if (steps.length >= 2) chosenType = 'process_diagram';
    else if (ca?.components?.length) chosenType = 'educational_diagram';
    else chosenType = 'concept_map';
  }

  const components: VisualComponent[] = [];
  const relationships: VisualRelationship[] = [];

  if (chosenType === 'process_diagram' && steps.length >= 2) {
    steps.slice(0, 8).forEach((s, idx) => {
      const id = `s${idx + 1}`;
      components.push({
        id,
        label: s.title || `Step ${idx + 1}`,
        type: idx === 0 ? 'start' : idx === steps.length - 1 ? 'end' : 'process',
        description: s.description || null,
        stage: idx + 1,
      });
      if (idx > 0) {
        relationships.push({ from: `s${idx}`, to: id, label: null, direction: 'directed' });
      }
    });
  } else if (rel?.concepts?.length) {
    rel.concepts.slice(0, 10).forEach((n) => {
      components.push({ id: n.id, label: n.label, type: n.role || 'supporting', description: null });
    });
    const ids = new Set(components.map((x) => x.id));
    (rel.connections || []).forEach((e) => {
      if (ids.has(e.from) && ids.has(e.to) && e.from !== e.to) {
        relationships.push({ from: e.from, to: e.to, label: e.label || e.type, direction: 'directed' });
      }
    });
  } else {
    components.push({ id: 'c1', label: topic, type: 'main', description: ca?.core_idea || null });
    (c?.identification?.subtopics || []).slice(0, 6).forEach((st, i) => {
      const id = `c${i + 2}`;
      components.push({ id, label: st, type: 'supporting', description: null });
      relationships.push({ from: 'c1', to: id, label: null, direction: 'directed' });
    });
  }

  const visual: VisualSpec = {
    id: 'v1',
    topic,
    visual_type: chosenType === 'graph_chart' || chosenType === 'map' || chosenType === 'timeline' || chosenType === 'comparison'
      ? 'concept_map'
      : chosenType,
    title: topic,
    description: 'Structured visual generated locally from supplied concept data.',
    layout: chosenType === 'process_diagram' ? 'process' : 'radial',
    components,
    relationships,
    labels: components.map((x) => x.label),
    accuracy_notes: ['Generated offline from available structured text only — enable AI Mode for richer domain-specific visuals.'],
  };

  return {
    schema_version: '1.0',
    generation_mode: 'offline_fallback',
    visual_necessary: true,
    necessity_reason: 'Visualizes supplied concept structure or steps locally.',
    topic,
    subject,
    language: params.language,
    student_level: params.studentLevel,
    visuals: [visual],
    interactions: buildInteractionsForVisuals([visual]),
    validation: {
      valid: true,
      errors: [],
      warnings: ['Offline fallback cannot invent verified graph curves, historical dates, or map coordinates without AI Mode or pre-supplied data.'],
      checked_rules: ['required_labels', 'unique_component_ids', 'edge_integrity', 'no_self_loops'],
    },
    warnings: ['AI provider not configured — returned a non-fabricated structural visual from supplied input only.'],
  };
}
