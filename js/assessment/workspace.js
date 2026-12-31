/**
 * LabTouch — AI Assessment Runner & Personalised Learning Progress Dashboard
 * Supports Practice / Test / Revision / Adaptive modes, timer, mark-for-review,
 * confirmation before submit, immediate feedback (Practice Mode), rich post-submission
 * analytics, SVG accuracy trend chart, and zero-loss bilingual switching.
 */

const STUDENT_ID_KEY = 'labtouch_student_id';
const SVG_NS = 'http://www.w3.org/2000/svg';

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

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    node.setAttribute(k, String(v));
  }
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

export function getStudentId() {
  try {
    let id = localStorage.getItem(STUDENT_ID_KEY);
    if (!id) {
      id = `stu_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(STUDENT_ID_KEY, id);
    }
    return id;
  } catch {
    return 'default_student';
  }
}

function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function renderTrendChart(trend) {
  const W = 480;
  const H = 140;
  const ml = 36;
  const mr = 16;
  const mt = 14;
  const mb = 26;
  const pw = W - ml - mr;
  const ph = H - mt - mb;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'asmt-trend-svg', role: 'img', 'aria-label': 'Accuracy trend chart' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, rx: 12, fill: '#f8fbff' }));

  [0, 50, 100].forEach((pct) => {
    const y = mt + (1 - pct / 100) * ph;
    svg.appendChild(svgEl('line', { x1: ml, y1: y, x2: ml + pw, y2: y, stroke: '#e2ebf7', 'stroke-width': 1 }));
    svg.appendChild(svgEl('text', { x: ml - 6, y: y + 4, 'text-anchor': 'end', 'font-size': 10, fill: '#64748b' }, `${pct}%`));
  });

  if (trend.length > 0) {
    const step = trend.length > 1 ? pw / (trend.length - 1) : 0;
    const pts = trend.map((pt, i) => ({
      x: trend.length === 1 ? ml + pw / 2 : ml + i * step,
      y: mt + (1 - Math.max(0, Math.min(100, pt.percentage)) / 100) * ph,
      pt,
    }));
    if (pts.length > 1) {
      const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
      svg.appendChild(svgEl('path', { d, fill: 'none', stroke: '#2563eb', 'stroke-width': 2.5, 'stroke-linecap': 'round' }));
    }
    pts.forEach((p) => {
      svg.appendChild(svgEl('circle', { cx: p.x, cy: p.y, r: 4.5, fill: p.pt.percentage >= 80 ? '#059669' : p.pt.percentage >= 50 ? '#d97706' : '#dc2626', stroke: '#fff', 'stroke-width': 1.5 }));
      svg.appendChild(svgEl('text', { x: p.x, y: H - 8, 'text-anchor': 'middle', 'font-size': 10, fill: '#475569' }, p.pt.label));
    });
  }
  return svg;
}

export function renderProgressDashboard(container, progress, strings = {}) {
  if (!container) return;
  container.innerHTML = '';
  if (!progress) return;

  const S = {
    dashTitle: 'Personalised Learning Dashboard',
    emptyMsg: 'Complete your first assessment to see real accuracy trends, mastery status, and tailored recommendations.',
    overallAcc: 'Overall Accuracy',
    completed: 'Topics Completed',
    mastered: 'Topics Mastered',
    streak: 'Streak',
    level: 'Level',
    strongTitle: 'Strong Concepts',
    weakTitle: 'Learning Gaps to Close',
    historyTitle: 'Recent Assessments',
    ...strings,
  };

  const wrap = el('div', { className: 'asmt-dash' });
  const head = el('div', { className: 'asmt-dash-head' });
  head.appendChild(el('h3', {}, S.dashTitle));
  head.appendChild(el('span', { className: 'asmt-pill is-level' }, `${S.level}: ${progress.current_difficulty}`));
  wrap.appendChild(head);

  if (progress.insufficient_data) {
    wrap.appendChild(el('div', { className: 'asmt-empty' }, S.emptyMsg));
    container.appendChild(wrap);
    return;
  }

  const stats = el('div', { className: 'asmt-stats-grid' });
  [
    { k: S.overallAcc, v: progress.overall_accuracy_pct !== null ? `${progress.overall_accuracy_pct}%` : '—' },
    { k: S.completed, v: String(progress.topics_completed_count) },
    { k: S.mastered, v: String(progress.topics_mastered_count) },
    { k: S.streak, v: `${progress.current_streak} (best ${progress.best_streak})` },
  ].forEach((it) => {
    const b = el('div', { className: 'asmt-stat' });
    b.appendChild(el('span', { className: 'asmt-stat-k' }, it.k));
    b.appendChild(el('span', { className: 'asmt-stat-v mono' }, it.v));
    stats.appendChild(b);
  });
  wrap.appendChild(stats);

  if (progress.accuracy_trend?.length) {
    wrap.appendChild(renderTrendChart(progress.accuracy_trend));
  }

  // Topic status chips distinguishing Attempted vs Completed vs Mastered
  if (progress.topic_records?.length) {
    const tRow = el('div', { className: 'asmt-chip-row' });
    progress.topic_records.forEach((tr) => {
      tRow.appendChild(el('span', { className: `asmt-topic-chip is-${tr.status}` }, `${tr.topic}: ${tr.status} (${tr.best_pct}%)`));
    });
    wrap.appendChild(tRow);
  }

  const cw = el('div', { className: 'asmt-insights' });
  if (progress.strong_concepts?.length) cw.appendChild(el('div', { className: 'asmt-ins is-ok' }, `${S.strongTitle}: ${progress.strong_concepts.join(', ')}`));
  if (progress.weak_concepts?.length) cw.appendChild(el('div', { className: 'asmt-ins is-warn' }, `${S.weakTitle}: ${progress.weak_concepts.join(', ')}`));
  if (cw.childNodes.length) wrap.appendChild(cw);

  if (progress.recent_history?.length) {
    const hBox = el('div', { className: 'asmt-hist' });
    hBox.appendChild(el('strong', {}, S.historyTitle));
    const list = el('div', { className: 'asmt-hist-list' });
    progress.recent_history.slice(0, 5).forEach((h) => {
      const row = el('div', { className: 'asmt-hist-row' });
      row.appendChild(el('span', {}, `${h.topic} (${h.mode})`));
      row.appendChild(el('span', { className: 'mono' }, `${h.total_score}/${h.max_score} · ${h.percentage}%`));
      list.appendChild(row);
    });
    hBox.appendChild(list);
    wrap.appendChild(hBox);
  }

  container.appendChild(wrap);
}

export function renderAssessmentWorkspace(container, assessment, strings = {}, langCode = 'en', opts = {}) {
  if (!container) return;
  if (typeof container._labtouchAsmtCleanup === 'function') container._labtouchAsmtCleanup();
  container.innerHTML = '';
  if (!assessment || !Array.isArray(assessment.questions) || !assessment.questions.length) return;

  const S = {
    badgeAi: 'AI Assessment',
    badgeOffline: 'Offline Check-In',
    markReview: 'Mark for Review',
    markedReview: 'Marked for Review',
    hintBtn: 'Hint',
    checkBtn: 'Check Answer',
    prevBtn: 'Previous',
    nextBtn: 'Next',
    submitBtn: 'Submit Assessment',
    confirmSubmit: 'Submit assessment now? You can still review unanswered items first.',
    reportTitle: 'Assessment Report',
    conceptsTitle: 'Performance by Concept',
    diffTitle: 'Performance by Difficulty',
    masteredTitle: 'Objectives Mastered',
    gapsTitle: 'Learning Gaps Detected',
    recsTitle: 'Recommended Next Steps',
    openEngineBtn: 'Open',
    ...strings,
  };

  const studentId = getStudentId();
  const state = opts.state || {
    currentIdx: 0,
    answers: {},
    flagged: new Set(),
    hintsUsed: 0,
    elapsedSec: 0,
    submitted: null,
    instantFeedback: {},
  };
  const questions = assessment.questions;

  let tickTimer = null;
  container._labtouchAsmtCleanup = () => {
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
  };

  const card = el('div', { className: 'asmt-card' });

  // Header
  const head = el('div', { className: 'asmt-header' });
  const badges = el('div', { className: 'asmt-badges' });
  badges.appendChild(el('span', { className: assessment.generation_mode === 'ai' ? 'asmt-pill is-ai' : 'asmt-pill is-offline' }, assessment.generation_mode === 'ai' ? S.badgeAi : S.badgeOffline));
  badges.appendChild(el('span', { className: 'asmt-pill is-mode' }, assessment.mode));
  badges.appendChild(el('span', { className: 'asmt-pill is-level' }, assessment.student_level));
  const timerBadge = el('span', { className: 'asmt-pill mono' }, assessment.time_limit_seconds ? `⏱ ${fmtTime(assessment.time_limit_seconds - state.elapsedSec)}` : `⏱ ${fmtTime(state.elapsedSec)}`);
  badges.appendChild(timerBadge);
  head.appendChild(badges);
  head.appendChild(el('h2', { className: 'asmt-title' }, (assessment.title_i18n && assessment.title_i18n[langCode]) || assessment.title));
  card.appendChild(head);

  const navPalette = el('div', { className: 'asmt-palette' });
  const stage = el('div', { className: 'asmt-stage' });
  const navRow = el('div', { className: 'asmt-nav-row' });
  const reportBox = el('div', { className: 'asmt-report', hidden: true });
  const dashBox = el('div', { className: 'asmt-dash-box' });

  card.append(navPalette, stage, navRow, reportBox, dashBox);
  container.appendChild(card);

  // Start timer
  if (!state.submitted) {
    tickTimer = setInterval(() => {
      if (!document.body.contains(card)) {
        clearInterval(tickTimer);
        return;
      }
      state.elapsedSec += 1;
      if (assessment.time_limit_seconds) {
        const left = Math.max(0, assessment.time_limit_seconds - state.elapsedSec);
        timerBadge.textContent = `⏱ ${fmtTime(left)}`;
        if (left === 0 && !state.submitted) doSubmit(true);
      } else {
        timerBadge.textContent = `⏱ ${fmtTime(state.elapsedSec)}`;
      }
    }, 1000);
  }

  function loadDash() {
    fetch(`/api/learning/progress?studentId=${encodeURIComponent(studentId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => { if (p) renderProgressDashboard(dashBox, p, S); })
      .catch(() => {});
  }
  loadDash();

  function renderPalette() {
    navPalette.innerHTML = '';
    questions.forEach((q, i) => {
      const answered = state.answers[q.question_id] !== undefined && state.answers[q.question_id] !== '' && !(Array.isArray(state.answers[q.question_id]) && state.answers[q.question_id].length === 0);
      const cls = ['asmt-qdot'];
      if (i === state.currentIdx && !state.submitted) cls.push('is-active');
      if (answered) cls.push('is-done');
      if (state.flagged.has(q.question_id)) cls.push('is-flag');
      const btn = el('button', { type: 'button', className: cls.join(' ') }, `${i + 1}`);
      btn.addEventListener('click', () => {
        state.currentIdx = i;
        renderQuestion();
      });
      navPalette.appendChild(btn);
    });
  }

  function renderQuestion() {
    if (state.submitted) {
      stage.hidden = true;
      navRow.hidden = true;
      renderReport(state.submitted);
      return;
    }
    stage.hidden = false;
    navRow.hidden = false;
    renderPalette();

    const q = questions[state.currentIdx];
    stage.innerHTML = '';

    const meta = el('div', { className: 'asmt-qmeta' });
    meta.appendChild(el('span', { className: 'asmt-pill' }, `Q ${state.currentIdx + 1}/${questions.length}`));
    meta.appendChild(el('span', { className: 'asmt-pill is-mode' }, q.question_type.replace(/_/g, ' ')));
    meta.appendChild(el('span', { className: 'asmt-pill is-level' }, q.difficulty));
    meta.appendChild(el('span', { className: 'asmt-pill' }, q.concept_tag));
    meta.appendChild(el('span', { className: 'asmt-pill' }, `${q.max_marks} marks`));
    stage.appendChild(meta);

    stage.appendChild(el('h3', { className: 'asmt-qprompt' }, (q.prompt_i18n && q.prompt_i18n[langCode]) || q.prompt));
    if (q.diagram_note) stage.appendChild(el('div', { className: 'asmt-note' }, `📊 ${q.diagram_note}`));
    if (q.code_snippet) {
      const pre = el('pre', { className: 'act-code-block' });
      pre.appendChild(el('code', {}, q.code_snippet));
      stage.appendChild(pre);
    }

    const inputWrap = el('div', { className: 'asmt-input-wrap' });
    const existing = state.answers[q.question_id];

    if (q.question_type === 'true_false') {
      const grp = el('div', { className: 'asmt-tf-row' });
      [true, false].forEach((bVal) => {
        const btn = el('button', { type: 'button', className: existing === bVal ? 'act-opt-btn is-selected' : 'act-opt-btn' }, bVal ? 'True' : 'False');
        btn.addEventListener('click', () => {
          state.answers[q.question_id] = bVal;
          renderQuestion();
        });
        grp.appendChild(btn);
      });
      inputWrap.appendChild(grp);
    } else if (q.options?.length && q.question_type !== 'mcq_multi') {
      const list = el('div', { className: 'act-options' });
      q.options.forEach((opt, i) => {
        const btn = el('button', { type: 'button', className: existing === i ? 'act-opt-btn is-selected' : 'act-opt-btn' });
        btn.appendChild(el('span', { className: 'act-opt-letter' }, String.fromCharCode(65 + i)));
        btn.appendChild(el('span', {}, opt));
        btn.addEventListener('click', () => {
          state.answers[q.question_id] = i;
          renderQuestion();
        });
        list.appendChild(btn);
      });
      inputWrap.appendChild(list);
    } else if (q.question_type === 'mcq_multi') {
      const picked = new Set(Array.isArray(existing) ? existing : []);
      const list = el('div', { className: 'act-options' });
      (q.options || []).forEach((opt, i) => {
        const on = picked.has(i);
        const btn = el('button', { type: 'button', className: on ? 'act-opt-btn is-selected' : 'act-opt-btn' });
        btn.appendChild(el('span', { className: 'act-opt-check' }, on ? '☑' : '☐'));
        btn.appendChild(el('span', {}, opt));
        btn.addEventListener('click', () => {
          if (picked.has(i)) picked.delete(i);
          else picked.add(i);
          state.answers[q.question_id] = [...picked];
          renderQuestion();
        });
        list.appendChild(btn);
      });
      inputWrap.appendChild(list);
    } else if (q.question_type === 'fill_blank') {
      const cur = existing && typeof existing === 'object' ? { ...existing } : {};
      const box = el('div', { className: 'act-blank-sentence' });
      String(q.template_text || '').split(/(\{\{[^}]+\}\})/g).forEach((part) => {
        const m = part.match(/^\{\{([^}]+)\}\}$/);
        if (m) {
          const bid = m[1].trim();
          const inp = el('input', { type: 'text', className: 'act-blank-input', value: cur[bid] || '', placeholder: bid });
          inp.addEventListener('input', () => {
            cur[bid] = inp.value;
            state.answers[q.question_id] = { ...cur };
            renderPalette();
          });
          box.appendChild(inp);
        } else if (part) box.appendChild(document.createTextNode(part));
      });
      inputWrap.appendChild(box);
    } else if (q.question_type === 'matching') {
      const cur = existing && typeof existing === 'object' ? { ...existing } : {};
      const rights = (q.pairs || []).map((p) => p.right);
      const grid = el('div', { className: 'act-match-grid' });
      (q.pairs || []).forEach((p) => {
        const row = el('div', { className: 'act-match-row' });
        row.appendChild(el('span', { className: 'act-match-left' }, p.left));
        row.appendChild(el('span', { className: 'act-match-arrow' }, '→'));
        const sel = el('select', { className: 'select-input' });
        sel.appendChild(el('option', { value: '' }, 'Select…'));
        rights.forEach((r) => {
          const o = el('option', { value: r }, r);
          if (cur[p.id] === r) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener('change', () => {
          cur[p.id] = sel.value;
          state.answers[q.question_id] = { ...cur };
          renderPalette();
        });
        row.appendChild(sel);
        grid.appendChild(row);
      });
      inputWrap.appendChild(grid);
    } else if (q.question_type === 'ordering') {
      const arr = Array.isArray(existing) ? existing.slice() : (q.items || []).slice();
      state.answers[q.question_id] = arr;
      const list = el('div', { className: 'act-order-list' });
      arr.forEach((txt, i) => {
        const row = el('div', { className: 'act-order-row' });
        row.appendChild(el('span', { className: 'act-order-num mono' }, `${i + 1}.`));
        row.appendChild(el('span', { className: 'act-order-label' }, txt));
        const up = el('button', { type: 'button', className: 'btn-quiet act-move-btn' }, '↑');
        const dn = el('button', { type: 'button', className: 'btn-quiet act-move-btn' }, '↓');
        up.disabled = i === 0;
        dn.disabled = i === arr.length - 1;
        up.addEventListener('click', () => {
          [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
          state.answers[q.question_id] = arr;
          renderQuestion();
        });
        dn.addEventListener('click', () => {
          [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
          state.answers[q.question_id] = arr;
          renderQuestion();
        });
        row.append(up, dn);
        list.appendChild(row);
      });
      inputWrap.appendChild(list);
    } else if (q.question_type === 'descriptive' || q.question_type === 'short_answer') {
      const ta = el('textarea', { className: 'topic-textarea asmt-ta', placeholder: 'Write your answer clearly in your own words…' });
      ta.value = typeof existing === 'string' ? existing : '';
      ta.addEventListener('input', () => {
        state.answers[q.question_id] = ta.value;
        renderPalette();
      });
      inputWrap.appendChild(ta);
    } else {
      const inp = el('input', {
        type: q.expected_numeric !== null && q.expected_numeric !== undefined ? 'number' : 'text',
        step: 'any',
        className: 'act-text-input',
        value: existing !== undefined ? String(existing) : '',
        placeholder: q.expected_numeric !== null && q.expected_numeric !== undefined ? 'Enter numeric value…' : 'Enter answer…',
      });
      inp.addEventListener('input', () => {
        state.answers[q.question_id] = inp.value;
        renderPalette();
      });
      inputWrap.appendChild(inp);
    }
    stage.appendChild(inputWrap);

    // Practice Mode actions: Hint + Instant Check + Mark for Review
    const qActs = el('div', { className: 'act-actions-row' });
    const flagBtn = el('button', { type: 'button', className: 'btn-quiet' }, state.flagged.has(q.question_id) ? `🚩 ${S.markedReview}` : `🏳 ${S.markReview}`);
    flagBtn.addEventListener('click', () => {
      if (state.flagged.has(q.question_id)) state.flagged.delete(q.question_id);
      else state.flagged.add(q.question_id);
      renderQuestion();
    });

    const hintBox = el('div', { className: 'act-hint-box', hidden: true }, `💡 ${q.hint}`);
    if (assessment.mode !== 'test') {
      const hBtn = el('button', { type: 'button', className: 'btn-quiet' }, S.hintBtn);
      hBtn.addEventListener('click', () => {
        if (hintBox.hidden) state.hintsUsed += 1;
        hintBox.hidden = !hintBox.hidden;
      });
      const cBtn = el('button', { type: 'button', className: 'btn btn-teal' }, S.checkBtn);
      cBtn.addEventListener('click', async () => {
        cBtn.disabled = true;
        try {
          const r = await fetch('/api/assessment/evaluate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ studentId, question: q, response: state.answers[q.question_id], language: assessment.language }),
          });
          if (r.ok) {
            state.instantFeedback[q.question_id] = await r.json();
            renderQuestion();
          }
        } finally { cBtn.disabled = false; }
      });
      qActs.append(cBtn, hBtn, flagBtn);
    } else {
      qActs.append(flagBtn);
    }
    stage.append(qActs, hintBox);

    const fb = state.instantFeedback[q.question_id];
    if (fb && assessment.mode !== 'test') {
      const fBox = el('div', { className: `act-feedback is-${fb.status === 'needs_review' ? 'partial' : fb.status}` });
      fBox.appendChild(el('strong', {}, `${fb.feedback_title} (${fb.score}/${fb.max_marks})`));
      fBox.appendChild(el('p', { className: 'act-fb-msg' }, fb.feedback_message));
      stage.appendChild(fBox);
    }

    // Bottom Navigation & Submit
    navRow.innerHTML = '';
    const prev = el('button', { type: 'button', className: 'btn btn-quiet' }, S.prevBtn);
    const next = el('button', { type: 'button', className: 'btn btn-primary' }, S.nextBtn);
    const sub = el('button', { type: 'button', className: 'btn btn-teal asmt-submit-btn' }, S.submitBtn);
    prev.disabled = state.currentIdx === 0;
    next.disabled = state.currentIdx >= questions.length - 1;
    prev.addEventListener('click', () => { state.currentIdx--; renderQuestion(); });
    next.addEventListener('click', () => { state.currentIdx++; renderQuestion(); });
    sub.addEventListener('click', () => doSubmit(false));
    navRow.append(prev, next, sub);
  }

  async function doSubmit(force = false) {
    if (!force && !window.confirm(S.confirmSubmit)) return;
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    try {
      const resp = await fetch('/api/assessment/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          assessment,
          answers: state.answers,
          timeTakenSeconds: state.elapsedSec,
          hintsUsed: state.hintsUsed,
        }),
      });
      if (!resp.ok) throw new Error('Submit failed');
      const data = await resp.json();
      state.submitted = data.attempt;
      renderQuestion();
      if (data.profile) {
        renderProgressDashboard(dashBox, {
          insufficient_data: false,
          overall_accuracy_pct: data.profile.overall_accuracy_pct,
          current_difficulty: data.profile.current_difficulty,
          topics_completed_count: data.profile.topics_completed.length,
          topics_mastered_count: data.profile.topics_mastered.length,
          topic_records: Object.values(data.profile.topic_records),
          strong_concepts: data.profile.objectives_mastered,
          weak_concepts: data.profile.weak_concepts,
          current_streak: data.profile.current_streak,
          best_streak: data.profile.best_streak,
          accuracy_trend: data.profile.accuracy_trend,
          recent_history: data.profile.history.slice(-8).reverse(),
        }, S);
      }
    } catch {
      alert('Could not submit assessment right now.');
    }
  }

  function renderReport(attempt) {
    reportBox.hidden = false;
    reportBox.innerHTML = '';
    reportBox.appendChild(el('h3', { className: 'asmt-rep-title' }, `${S.reportTitle}: ${attempt.total_score}/${attempt.max_score} (${attempt.percentage}%)`));

    const summary = el('div', { className: 'asmt-stats-grid' });
    [
      { k: 'Correct', v: String(attempt.correct_count) },
      { k: 'Partial', v: String(attempt.partial_count) },
      { k: 'Incorrect', v: String(attempt.incorrect_count) },
      { k: 'Time', v: fmtTime(attempt.time_taken_seconds) },
    ].forEach((s) => {
      const b = el('div', { className: 'asmt-stat' });
      b.appendChild(el('span', { className: 'asmt-stat-k' }, s.k));
      b.appendChild(el('span', { className: 'asmt-stat-v mono' }, s.v));
      summary.appendChild(b);
    });
    reportBox.appendChild(summary);

    if (attempt.adaptive_difficulty?.reason) {
      reportBox.appendChild(el('div', { className: 'act-diff-badge' }, `🎯 ${attempt.adaptive_difficulty.reason}`));
    }

    if (attempt.concept_performance?.length) {
      reportBox.appendChild(el('h4', {}, S.conceptsTitle));
      const list = el('div', { className: 'asmt-chip-row' });
      attempt.concept_performance.forEach((c) => {
        list.appendChild(el('span', { className: `asmt-topic-chip is-${c.status === 'mastered' ? 'mastered' : c.status === 'needs_improvement' ? 'completed' : 'attempted'}` }, `${c.concept_tag}: ${c.accuracy_pct}% (${c.status.replace(/_/g, ' ')})`));
      });
      reportBox.appendChild(list);
    }

    if (attempt.difficulty_performance?.length) {
      reportBox.appendChild(el('h4', {}, S.diffTitle));
      const list = el('div', { className: 'asmt-chip-row' });
      attempt.difficulty_performance.forEach((d) => {
        list.appendChild(el('span', { className: 'asmt-pill is-level' }, `${d.difficulty}: ${d.accuracy_pct}% (${d.count}Q)`));
      });
      reportBox.appendChild(list);
    }

    if (attempt.recommendations?.length) {
      reportBox.appendChild(el('h4', {}, S.recsTitle));
      const rList = el('div', { className: 'asmt-recs' });
      attempt.recommendations.forEach((rec) => {
        const row = el('div', { className: 'asmt-rec-card' });
        const copy = el('div');
        copy.appendChild(el('strong', {}, rec.title));
        copy.appendChild(el('p', {}, rec.reason));
        row.appendChild(copy);
        if (typeof opts.onOpenEngine === 'function' && rec.target_engine) {
          const btn = el('button', { type: 'button', className: 'btn btn-primary asmt-rec-btn' }, S.openEngineBtn);
          btn.addEventListener('click', () => opts.onOpenEngine(rec));
          row.appendChild(btn);
        }
        rList.appendChild(row);
      });
      reportBox.appendChild(rList);
    }
  }

  renderQuestion();
  return state;
}
