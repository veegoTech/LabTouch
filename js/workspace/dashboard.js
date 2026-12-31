/**
 * LabTouch — Unified Student Learning Dashboard
 * Displays Continue Learning, Recently Studied Topics, live Progress summary,
 * and Personalised Recommendations without overcrowding.
 */

import { getStudentId, renderProgressDashboard } from '../assessment/workspace.js';
import { loadStudentSessions } from './planner.js';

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

export function renderStudentDashboard(container, strings = {}, callbacks = {}) {
  if (!container) return;
  container.innerHTML = '';

  const S = {
    welcomeTitle: 'Your Learning Hub',
    welcomeSub: 'Enter any topic above to launch an AI-tailored workspace — or pick up right where you left off.',
    startBtn: 'Start New Topic',
    recentTitle: 'Continue Learning & Recent Topics',
    recentEmpty: 'No topics started yet. Enter any school topic above and click Start Unified Lesson!',
    resumeBtn: 'Resume',
    recsTitle: 'Recommended Next Steps',
    recsEmpty: 'Complete your first assessment to unlock personalised recommendations.',
    openBtn: 'Open',
    sectionsLabel: 'sections',
    doneLabel: 'done',
    ...strings,
  };

  const studentId = getStudentId();
  const wrap = el('div', { className: 'udash-card' });

  // Welcome strip
  const top = el('div', { className: 'udash-top' });
  const copy = el('div');
  copy.appendChild(el('h2', { className: 'udash-title' }, S.welcomeTitle));
  copy.appendChild(el('p', { className: 'udash-sub' }, S.welcomeSub));
  const startBtn = el('button', { type: 'button', className: 'btn btn-primary' }, S.startBtn);
  startBtn.addEventListener('click', () => callbacks.onStartNew?.());
  top.append(copy, startBtn);
  wrap.appendChild(top);

  // Recent / Continue Learning grid
  const recentSec = el('div', { className: 'udash-sec' });
  recentSec.appendChild(el('h3', {}, S.recentTitle));
  const sessions = loadStudentSessions(studentId);
  if (sessions.length === 0) {
    recentSec.appendChild(el('div', { className: 'asmt-empty' }, S.recentEmpty));
  } else {
    const grid = el('div', { className: 'udash-grid' });
    sessions.slice(0, 6).forEach((s) => {
      const done = (s.completedSections || []).length;
      const total = (s.sections || []).length || 1;
      const pct = Math.round((done / total) * 100);
      const card = el('article', { className: 'udash-topic-card' });
      if (s.subject) card.appendChild(el('span', { className: 'asmt-pill is-ai' }, s.subject));
      card.appendChild(el('h4', {}, s.topic));
      card.appendChild(el('span', { className: 'udash-meta mono' }, `${done}/${total} ${S.doneLabel} (${pct}%) · ${s.studentLevel}`));
      const bar = el('div', { className: 'udash-bar' });
      bar.appendChild(el('span', { className: 'udash-bar-fill', style: `width:${pct}%` }));
      card.appendChild(bar);
      const btn = el('button', { type: 'button', className: 'btn btn-teal udash-resume-btn' }, S.resumeBtn);
      btn.addEventListener('click', () => callbacks.onResumeSession?.(s));
      card.appendChild(btn);
      grid.appendChild(card);
    });
    recentSec.appendChild(grid);
  }
  wrap.appendChild(recentSec);

  // Live Progress Dashboard slot (from Prompt 10 backend!)
  const progSlot = el('div', { className: 'udash-prog-slot' });
  wrap.appendChild(progSlot);

  // Personalised Recommendations slot
  const recSec = el('div', { className: 'udash-sec' });
  recSec.appendChild(el('h3', {}, S.recsTitle));
  const recBody = el('div', { className: 'udash-rec-list' });
  recSec.appendChild(recBody);
  wrap.appendChild(recSec);

  container.appendChild(wrap);

  // Fetch live progress & recommendations (non-blocking)
  if (typeof fetch === 'function') {
    fetch(`/api/learning/progress?studentId=${encodeURIComponent(studentId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (p) renderProgressDashboard(progSlot, p, S.progressStrings || {});
      })
      .catch(() => {});

    fetch(`/api/learning/recommendations?studentId=${encodeURIComponent(studentId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        recBody.innerHTML = '';
        const recs = data?.recommendations || [];
        if (!recs.length) {
          recBody.appendChild(el('div', { className: 'asmt-empty' }, S.recsEmpty));
          return;
        }
        recs.slice(0, 4).forEach((rec) => {
          const row = el('div', { className: 'asmt-rec-card' });
          const c = el('div');
          c.appendChild(el('strong', {}, rec.title));
          c.appendChild(el('p', {}, rec.reason));
          row.appendChild(c);
          const btn = el('button', { type: 'button', className: 'btn btn-primary asmt-rec-btn' }, S.openBtn);
          btn.addEventListener('click', () => callbacks.onRecommendation?.(rec));
          row.appendChild(btn);
          recBody.appendChild(row);
        });
      })
      .catch(() => {
        recBody.innerHTML = '';
        recBody.appendChild(el('div', { className: 'asmt-empty' }, S.recsEmpty));
      });
  }
}
