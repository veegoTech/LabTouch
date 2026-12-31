/**
 * LabTouch — Unified Intelligent Student Learning Workspace
 *
 * Brings ALL 9 LabTouch engines into ONE connected, lazy-loaded experience:
 *  - Dynamically renders ONLY the sections recommended by Teaching Method Selector
 *  - Fetches each section ONCE on demand and caches it (zero redundant API calls)
 *  - Reuses existing renderers (Explanation, Visual, Sequence, Simulation, Activity, Video, Assessment)
 *  - Resilient per-section error boundary (one failure never breaks the workspace!)
 *  - Persists viewed/completed progress per studentId for seamless resume
 */

import { renderExplanation } from '../explanation.js';
import { renderVisualWorkspace } from '../visuals/viewer.js';
import { renderSequencePlayer } from '../sequence/player.js';
import { renderSimulationWorkspace } from '../simulation/workspace.js';
import { renderActivityWorkspace } from '../activity/workspace.js';
import { renderVideoPlayer } from '../video/player.js';
import { getStudentId, renderAssessmentWorkspace } from '../assessment/workspace.js';
import { buildDynamicSections, computeSectionStatus, saveStudentSession } from './planner.js';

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

const SECTION_META = {
  explanation: { icon: '📘', en: 'Explanation', ta: 'விளக்கம்' },
  visual: { icon: '🖼️', en: 'Visuals', ta: 'வரைபடம்' },
  sequence: { icon: '🎬', en: 'Step-by-Step', ta: 'படிப்படியாக' },
  simulation: { icon: '🧪', en: 'Simulation', ta: 'சோதனை' },
  activity: { icon: '🧩', en: 'Activities', ta: 'பயிற்சிகள்' },
  video: { icon: '🎥', en: 'Video', ta: 'வீடியோ' },
  assessment: { icon: '📝', en: 'Assessment', ta: 'மதிப்பீடு' },
};

export function openUnifiedWorkspace(container, sessionInput, bundleStrings, langCode = 'en', callbacks = {}) {
  if (!container || !sessionInput) return null;
  container.innerHTML = '';

  const S = {
    backBtn: '← Back to Dashboard',
    markDone: 'Mark Complete',
    completed: 'Completed ✓',
    prevSection: '← Previous Section',
    nextSection: 'Next Section →',
    loadingText: 'Loading this learning section…',
    errorText: 'Could not load this section right now. Other sections remain ready to use.',
    retryBtn: 'Retry',
    planReasonLabel: 'Recommended Learning Path',
    ...(bundleStrings?.workspace || {}),
  };

  const studentId = getStudentId();
  const sections =
    Array.isArray(sessionInput.sections) && sessionInput.sections.length
      ? sessionInput.sections
      : buildDynamicSections(sessionInput.teachingPlan);

  const session = {
    sessionId: sessionInput.sessionId || `ws_${Date.now().toString(36)}`,
    topic: sessionInput.topic,
    subject: sessionInput.subject || sessionInput.concept?.identification?.subject || null,
    studentLevel: sessionInput.studentLevel || 'beginner',
    outputLanguage: sessionInput.outputLanguage || (langCode === 'ta' ? 'Tamil' : 'English'),
    useAi: Boolean(sessionInput.useAi),
    sections,
    viewedSections: new Set(sessionInput.viewedSections || []),
    completedSections: new Set(sessionInput.completedSections || []),
    activeSection: sections.includes(sessionInput.activeSection) ? sessionInput.activeSection : sections[0],
    concept: sessionInput.concept || null,
    teachingPlan: sessionInput.teachingPlan || null,
    cache: sessionInput.cache || {},
    errors: {},
  };

  function persist() {
    saveStudentSession(studentId, {
      ...session,
      viewedSections: [...session.viewedSections],
      completedSections: [...session.completedSections],
    });
  }

  let fontScale = 1; // 0.9 | 1 | 1.12

  const rootCard = el('div', { className: 'uw-card' });

  // Top Header Bar
  const topBar = el('div', { className: 'uw-topbar' });
  const backBtn = el('button', { type: 'button', className: 'btn-quiet uw-back-btn' }, S.backBtn);
  backBtn.addEventListener('click', () => {
    persist();
    callbacks.onBack?.();
  });

  const rightTools = el('div', { className: 'uw-tools' });
  const aMinus = el('button', { type: 'button', className: 'btn-quiet uw-font-btn', 'aria-label': 'Smaller text' }, 'A-');
  const aReset = el('button', { type: 'button', className: 'btn-quiet uw-font-btn', 'aria-label': 'Default text' }, 'A');
  const aPlus = el('button', { type: 'button', className: 'btn-quiet uw-font-btn', 'aria-label': 'Larger text' }, 'A+');
  rightTools.append(aMinus, aReset, aPlus);
  topBar.append(backBtn, rightTools);
  rootCard.appendChild(topBar);

  // Title & Completion Progress
  const header = el('div', { className: 'uw-header' });
  const badges = el('div', { className: 'asmt-badges' });
  if (session.subject) badges.appendChild(el('span', { className: 'asmt-pill is-ai' }, session.subject));
  badges.appendChild(el('span', { className: 'asmt-pill is-level' }, session.studentLevel));
  badges.appendChild(el('span', { className: 'asmt-pill' }, session.outputLanguage));
  const progText = el('span', { className: 'asmt-pill mono' });
  badges.appendChild(progText);
  header.appendChild(badges);
  header.appendChild(el('h2', { className: 'uw-title' }, session.topic));
  if (session.teachingPlan?.teaching_plan?.primary_methods?.length) {
    const names = session.teachingPlan.teaching_plan.primary_methods.map((m) => m.method.replace(/_/g, ' ')).join(' · ');
    header.appendChild(el('p', { className: 'uw-path' }, `${S.planReasonLabel}: ${names}`));
  }
  const progBar = el('div', { className: 'udash-bar' });
  const progFill = el('span', { className: 'udash-bar-fill' });
  progBar.appendChild(progFill);
  header.appendChild(progBar);
  rootCard.appendChild(header);

  // Dynamic Section Tabs
  const tabBar = el('nav', { className: 'uw-tabs', role: 'tablist', 'aria-label': 'Learning sections' });
  rootCard.appendChild(tabBar);

  // Active Section Content Host
  const contentHost = el('div', { className: 'uw-content' });
  rootCard.appendChild(contentHost);

  // Bottom Navigation Row
  const footerNav = el('div', { className: 'uw-footer-nav' });
  const prevBtn = el('button', { type: 'button', className: 'btn btn-quiet' }, S.prevSection);
  const doneBtn = el('button', { type: 'button', className: 'btn btn-teal' }, S.markDone);
  const nextBtn = el('button', { type: 'button', className: 'btn btn-primary' }, S.nextSection);
  footerNav.append(prevBtn, doneBtn, nextBtn);
  rootCard.appendChild(footerNav);

  container.appendChild(rootCard);

  function applyScale() {
    contentHost.style.fontSize = `${fontScale}rem`;
  }
  aMinus.addEventListener('click', () => { fontScale = Math.max(0.88, +(fontScale - 0.08).toFixed(2)); applyScale(); });
  aReset.addEventListener('click', () => { fontScale = 1; applyScale(); });
  aPlus.addEventListener('click', () => { fontScale = Math.min(1.24, +(fontScale + 0.08).toFixed(2)); applyScale(); });

  function updateProgressUI() {
    const doneCount = session.sections.filter((sec) => session.completedSections.has(sec)).length;
    const pct = Math.round((doneCount / session.sections.length) * 100);
    progText.textContent = `${doneCount}/${session.sections.length} (${pct}%)`;
    progFill.style.width = `${pct}%`;

    const isDone = session.completedSections.has(session.activeSection);
    doneBtn.textContent = isDone ? S.completed : S.markDone;
    doneBtn.classList.toggle('is-completed', isDone);

    const idx = session.sections.indexOf(session.activeSection);
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx >= session.sections.length - 1;
  }

  function renderTabs() {
    tabBar.innerHTML = '';
    session.sections.forEach((sec) => {
      const meta = SECTION_META[sec] || { icon: '•', en: sec, ta: sec };
      const st = computeSectionStatus({
        viewed: session.viewedSections.has(sec),
        completed: session.completedSections.has(sec),
      });
      const btn = el(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': sec === session.activeSection ? 'true' : 'false',
          className: `uw-tab is-${st}${sec === session.activeSection ? ' is-active' : ''}`,
        },
        `${meta.icon} ${langCode === 'ta' ? meta.ta : meta.en}${st === 'completed' ? ' ✓' : ''}`,
      );
      btn.addEventListener('click', () => selectSection(sec));
      tabBar.appendChild(btn);
    });
  }

  async function fetchSectionData(sec) {
    if (session.cache[sec]) return session.cache[sec];
    const baseBody = {
      topicText: session.topic,
      concept: session.concept || undefined,
      teachingPlan: session.teachingPlan || undefined,
      explanation: session.cache.explanation || undefined,
      studentLevel: session.studentLevel,
      outputLanguage: session.outputLanguage,
      allowOfflineFallback: !session.useAi,
    };

    let endpoint = '';
    let body = baseBody;
    if (sec === 'explanation') endpoint = '/api/explanation/generate';
    else if (sec === 'visual') endpoint = '/api/visual/generate';
    else if (sec === 'sequence') {
      endpoint = '/api/learning/sequence';
      body = { ...baseBody, visual: session.cache.visual?.visuals?.[0] || undefined };
    } else if (sec === 'simulation') endpoint = '/api/simulation/generate';
    else if (sec === 'activity') {
      endpoint = '/api/activity/generate';
      body = {
        ...baseBody,
        visual: session.cache.visual?.visuals?.[0] || undefined,
        sequence: session.cache.sequence || undefined,
        simulation: session.cache.simulation?.simulation || undefined,
      };
    } else if (sec === 'video') {
      endpoint = '/api/video/plan';
      body = {
        ...baseBody,
        visual: session.cache.visual?.visuals?.[0] || undefined,
        sequence: session.cache.sequence || undefined,
        simulation: session.cache.simulation?.simulation || undefined,
        durationPreference: 'standard',
      };
    } else if (sec === 'assessment') {
      endpoint = '/api/assessment/generate';
      body = { ...baseBody, studentId, mode: 'practice', questionCount: 5 };
    }

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-student-id': studentId },
      body: JSON.stringify(body),
    });
    let data = null;
    try { data = await resp.json(); } catch { /* ignore */ }
    if (!resp.ok) {
      throw new Error((data && data.error) || `Section request failed (${resp.status})`);
    }
    session.cache[sec] = data;
    return data;
  }

  function renderSectionContent(sec, data) {
    contentHost.innerHTML = '';
    const inner = el('div', { className: 'uw-section-inner' });
    contentHost.appendChild(inner);

    try {
      if (sec === 'explanation') {
        renderExplanation(inner, data, bundleStrings?.explanation || {}, {});
      } else if (sec === 'visual') {
        renderVisualWorkspace(inner, data, bundleStrings?.visual || {}, langCode);
      } else if (sec === 'sequence') {
        renderSequencePlayer(inner, data, bundleStrings?.sequence || {}, langCode);
      } else if (sec === 'simulation') {
        renderSimulationWorkspace(inner, data, bundleStrings?.simWorkspace || {}, langCode);
      } else if (sec === 'activity') {
        renderActivityWorkspace(inner, data, bundleStrings?.activityWorkspace || {}, langCode);
      } else if (sec === 'video') {
        renderVideoPlayer(inner, data, bundleStrings?.videoPlayer || {}, langCode);
      } else if (sec === 'assessment') {
        renderAssessmentWorkspace(inner, data, bundleStrings?.assessmentWorkspace || {}, langCode, {
          onOpenEngine: (rec) => {
            if (session.sections.includes(rec.target_engine)) {
              selectSection(rec.target_engine);
            }
          },
        });
      }
    } catch {
      inner.innerHTML = '';
      inner.appendChild(el('div', { className: 'error-box' }, S.errorText));
    }
  }

  async function selectSection(sec) {
    // Cleanup video/assessment timers on section switch
    const vidEl = contentHost.querySelector('.uw-section-inner');
    if (vidEl && typeof vidEl._labtouchVideoCleanup === 'function') vidEl._labtouchVideoCleanup();
    if (vidEl && typeof vidEl._labtouchAsmtCleanup === 'function') vidEl._labtouchAsmtCleanup();

    session.activeSection = sec;
    session.viewedSections.add(sec);
    persist();
    renderTabs();
    updateProgressUI();

    if (session.cache[sec]) {
      renderSectionContent(sec, session.cache[sec]);
      return;
    }

    contentHost.innerHTML = '';
    const loadBox = el('div', { className: 'uw-loading', role: 'status', 'aria-live': 'polite' });
    loadBox.appendChild(el('div', { className: 'spinner' }));
    loadBox.appendChild(el('p', {}, S.loadingText));
    contentHost.appendChild(loadBox);

    try {
      const data = await fetchSectionData(sec);
      if (session.activeSection === sec) {
        renderSectionContent(sec, data);
      }
    } catch (err) {
      session.errors[sec] = err instanceof Error ? err.message : S.errorText;
      if (session.activeSection === sec) {
        contentHost.innerHTML = '';
        const errBox = el('div', { className: 'uw-error', role: 'alert' });
        errBox.appendChild(el('p', {}, `${S.errorText} (${session.errors[sec]})`));
        const retry = el('button', { type: 'button', className: 'btn btn-primary' }, S.retryBtn);
        retry.addEventListener('click', () => {
          delete session.errors[sec];
          selectSection(sec);
        });
        errBox.appendChild(retry);
        contentHost.appendChild(errBox);
      }
    }
  }

  doneBtn.addEventListener('click', () => {
    if (session.completedSections.has(session.activeSection)) {
      session.completedSections.delete(session.activeSection);
    } else {
      session.completedSections.add(session.activeSection);
    }
    persist();
    renderTabs();
    updateProgressUI();
  });

  prevBtn.addEventListener('click', () => {
    const i = session.sections.indexOf(session.activeSection);
    if (i > 0) selectSection(session.sections[i - 1]);
  });
  nextBtn.addEventListener('click', () => {
    const i = session.sections.indexOf(session.activeSection);
    if (i < session.sections.length - 1) selectSection(session.sections[i + 1]);
  });

  selectSection(session.activeSection);
  return session;
}
