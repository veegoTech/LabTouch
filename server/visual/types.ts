/**
 * LabTouch — Universal Diagram & Educational Visual Engine Types
 * Flexible, structured, editable visual specifications covering all 8 visual types.
 * Zero hardcoded subject apps — every renderer consumes these generic schemas.
 */

import { type ConceptAnalysisResult } from '../concept/types.js';
import { type ExplanationResult } from '../explanation/types.js';
import { type StudentLevel, type TeachingSelectionResult } from '../teaching/types.js';

export type VisualType =
  | 'educational_diagram'
  | 'flowchart'
  | 'concept_map'
  | 'graph_chart'
  | 'timeline'
  | 'map'
  | 'comparison'
  | 'process_diagram';

export type GraphKind = 'line' | 'bar' | 'pie' | 'scatter' | 'function';

export interface LocalizedText {
  en?: string;
  ta?: string;
  [lang: string]: string | undefined;
}

export interface VisualComponent {
  id: string;
  label: string;
  label_i18n?: LocalizedText;
  type:
    | 'main'
    | 'input'
    | 'output'
    | 'process'
    | 'decision'
    | 'start'
    | 'end'
    | 'part'
    | 'supporting'
    | 'group'
    | string;
  description: string | null;
  stage?: number | null;
}

export interface VisualRelationship {
  from: string;
  to: string;
  label: string | null;
  label_i18n?: LocalizedText;
  direction?: 'directed' | 'bidirectional' | 'undirected';
}

export interface GraphSeries {
  id: string;
  label: string;
  label_i18n?: LocalizedText;
  color?: string | null;
  kind?: GraphKind;
  /** Verified mathematical expression in variable x (evaluated safely without eval) */
  function_expr?: string | null;
  points?: Array<{ x: number; y: number; label?: string | null }>;
}

export interface GraphData {
  kind: GraphKind;
  x_label: string;
  y_label: string;
  x_min?: number | null;
  x_max?: number | null;
  y_min?: number | null;
  y_max?: number | null;
  series: GraphSeries[];
  annotations?: Array<{ x: number; y: number; label: string }>;
}

export interface TimelineEvent {
  id: string;
  date_label: string;
  sort_year: number | null;
  title: string;
  title_i18n?: LocalizedText;
  description: string;
}

export interface MapMarker {
  id: string;
  label: string;
  label_i18n?: LocalizedText;
  lat: number;
  lon: number;
  description: string | null;
  category?: string | null;
}

export interface MapRoute {
  from_id: string;
  to_id: string;
  label: string | null;
}

export interface MapData {
  region: 'world' | 'india' | 'custom';
  bounds?: { min_lat: number; max_lat: number; min_lon: number; max_lon: number } | null;
  markers: MapMarker[];
  routes?: MapRoute[];
  note?: string | null;
}

export interface ComparisonData {
  left_title: string;
  right_title: string;
  rows: Array<{
    criterion: string;
    left: string;
    right: string;
  }>;
}

export interface VisualSpec {
  id: string;
  topic: string;
  visual_type: VisualType;
  title: string;
  title_i18n?: LocalizedText;
  description: string;
  layout: 'hierarchical' | 'radial' | 'process' | 'cycle' | 'grid' | 'flow' | 'chart' | 'timeline' | 'map' | 'comparison' | string;
  components: VisualComponent[];
  relationships: VisualRelationship[];
  labels: string[];
  graph?: GraphData | null;
  timeline_events?: TimelineEvent[] | null;
  map_data?: MapData | null;
  comparison_data?: ComparisonData | null;
  accuracy_notes: string[];
}

export interface InteractionConfig {
  hover_details: boolean;
  click_details: boolean;
  zoom_pan: boolean;
  toggle_labels: boolean;
  highlight_stages: boolean;
  fullscreen: boolean;
  download_svg: boolean;
}

export interface VisualValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  checked_rules: string[];
}

export interface VisualGenerationResult {
  schema_version: '1.0';
  generation_mode: 'ai' | 'offline_fallback';
  visual_necessary: boolean;
  necessity_reason: string;
  topic: string;
  subject: string | null;
  language: string;
  student_level: StudentLevel;
  visuals: VisualSpec[];
  interactions: InteractionConfig;
  validation: VisualValidationReport;
  warnings: string[];
}

export interface GenerateVisualRequest {
  concept?: Partial<ConceptAnalysisResult> | unknown;
  teachingPlan?: Partial<TeachingSelectionResult> | unknown;
  explanation?: Partial<ExplanationResult> | unknown;
  topicText?: unknown;
  visualType?: unknown;
  studentLevel?: unknown;
  outputLanguage?: unknown;
  allowOfflineFallback?: unknown;
}
