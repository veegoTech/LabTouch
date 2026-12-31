/**
 * LabTouch — Dynamic Learning Workspace Planner & Session Store
 *
 * Maps Teaching Method Selector outputs (primary_methods, secondary_methods,
 * learning_sequence) into the exact ordered set of relevant workspace sections.
 * NEVER shows irrelevant sections just to fill tabs.
 * Persists learning sessions strictly isolated per studentId.
 */

export const ALL_SECTIONS = [
  'explanation',
  'visual',
  'sequence',
  'simulation',
  'activity',
  'video',
  'assessment',
];

const METHOD_TO_SECTION = {
  text_explanation: 'explanation',
  real_world_examples: 'explanation',
  comparison: 'visual',
  diagram: 'visual',
  timeline: 'visual',
  map: 'visual',
  map_geographic: 'visual',
  graphs_charts: 'visual',
  step_by_step: 'sequence',
  step_by_step_explanation: 'sequence',
  animation: 'sequence',
  interactive_simulation: 'simulation',
  interactive_activity: 'activity',
  video_explanation: 'video',
  assessment: 'assessment',
};

const SEQUENCE_LABEL_TO_SECTION = {
  introduction: 'explanation',
  explanation: 'explanation',
  text_explanation: 'explanation',
  real_world_connection: 'explanation',
  real_world_examples: 'explanation',
  diagram: 'visual',
  visual: 'visual',
  visualisation: 'visual',
  timeline: 'visual',
  map: 'visual',
  map_geographic: 'visual',
  graph: 'visual',
  graphs_charts: 'visual',
  comparison: 'visual',
  flowchart: 'visual',
  step_by_step: 'sequence',
  step_by_step_explanation: 'sequence',
  animation: 'sequence',
  simulation: 'simulation',
  interactive_simulation: 'simulation',
  activity: 'activity',
  interactive_activity: 'activity',
  practice: 'activity',
  video: 'video',
  video_explanation: 'video',
  assessment: 'assessment',
  knowledge_check: 'assessment',
  quiz: 'assessment',
};

/**
 * Determine which workspace sections should be visible and in what order.
 * Guarantees at least `explanation` and `assessment` so students always have
 * a way to learn and verify understanding.
 */
export function buildDynamicSections(teachingPlan) {
  const selectedSet = new Set(['explanation', 'assessment']);

  if (teachingPlan?.teaching_plan) {
    const chosen = [
      ...(teachingPlan.teaching_plan.primary_methods || []),
      ...(teachingPlan.teaching_plan.secondary_methods || []),
    ];
    for (const item of chosen) {
      const m = String(item?.method || '').trim().toLowerCase();
      const mapped = METHOD_TO_SECTION[m];
      if (mapped) selectedSet.add(mapped);
    }
  }

  const ordered = [];
  const seq = Array.isArray(teachingPlan?.learning_sequence) ? teachingPlan.learning_sequence : [];
  for (const step of seq) {
    const key = String(step || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const sec = SEQUENCE_LABEL_TO_SECTION[key];
    if (sec && selectedSet.has(sec) && !ordered.includes(sec)) {
      ordered.push(sec);
    }
  }

  // Append any selected sections not explicitly named in learning_sequence
  for (const sec of ALL_SECTIONS) {
    if (selectedSet.has(sec) && !ordered.includes(sec)) {
      if (sec === 'assessment') continue;
      ordered.push(sec);
    }
  }
  if (selectedSet.has('assessment') && !ordered.includes('assessment')) {
    ordered.push('assessment');
  }

  return ordered;
}

/**
 * Honest mastery status helper.
 * NEVER marks a topic as 'mastered' just because a student opened it.
 */
export function computeSectionStatus({ viewed = false, attempted = false, completed = false, mastered = false }) {
  if (mastered) return 'mastered';
  if (completed) return 'completed';
  if (attempted) return 'attempted';
  if (viewed) return 'viewed';
  return 'pending';
}

// ---------------- Isolated Per-Student Session Store (localStorage) ----------------
function storageKey(studentId) {
  const safe = String(studentId || 'default_student').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return `labtouch_sessions_v1_${safe || 'default_student'}`;
}

export function loadStudentSessions(studentId, storageImpl = null) {
  const store = storageImpl || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return [];
  try {
    const raw = store.getItem(storageKey(studentId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStudentSession(studentId, session, storageImpl = null) {
  const store = storageImpl || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store || !session || !session.topic) return false;
  try {
    const list = loadStudentSessions(studentId, store).filter((s) => s.sessionId !== session.sessionId);
    const snapshot = {
      sessionId: session.sessionId,
      topic: session.topic,
      subject: session.subject || null,
      studentLevel: session.studentLevel || 'beginner',
      outputLanguage: session.outputLanguage || 'English',
      sections: Array.isArray(session.sections) ? session.sections : ['explanation', 'assessment'],
      viewedSections: Array.isArray(session.viewedSections) ? session.viewedSections : [],
      completedSections: Array.isArray(session.completedSections) ? session.completedSections : [],
      activeSection: session.activeSection || 'explanation',
      concept: session.concept || null,
      teachingPlan: session.teachingPlan || null,
      updatedAt: new Date().toISOString(),
    };
    list.unshift(snapshot);
    store.setItem(storageKey(studentId), JSON.stringify(list.slice(0, 8)));
    return true;
  } catch {
    return false;
  }
}
