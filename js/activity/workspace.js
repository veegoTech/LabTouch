/**
 * LabTouch — Universal Interactive Learning Activity Workspace & Dashboard
 * Renders genuinely distinct interactive widgets for all 11 activity types
 * (XSS-safe DOM creation, keyboard & touch-friendly, bilingual en/ta).
 * Connects directly to POST /api/activity/evaluate and GET /api/activity/progress.
 */

import { compileNamedExpression } from '../safe-math.js';

const SESSION_KEY = 'labtouch_activity_session_id';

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

function getSessionId() {
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `stu_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return 'default';
  }
}

function localized(item, field, langCode = 'en') {
  const i18nObj = item?.[`${field}_i18n`];
  if (i18nObj && i18nObj[langCode]) return i18nObj[langCode];
  return item?.[field] || '';
}

function shuffleCopy(arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function renderDashboard(container, progress, S) {
  container.innerHTML = '';
  if (!progress) return;

  const dash = el('div', { className: 'act-dash' });
  const head = el('div', { className: 'act-dash-head' });
  head.appendChild(el('h3', {}, S.dashboardTitle));
  head.appendChild(el('span', { className: 'act-pill is-level' }, `${S.levelLabel}: ${progress.current_difficulty}`));
  dash.appendChild(head);

  const stats = el('div', { className: 'act-stats-grid' });
  const items = [
    { k: S.statCompleted, v: String(progress.total_completed) },
    { k: S.statAccuracy, v: `${progress.accuracy_pct}%` },
    { k: S.statScore, v: `${progress.total_score}/${progress.max_possible_score || 0}` },
    { k: S.statStreak, v: `${progress.current_streak} (best ${progress.best_streak})` },
  ];
  items.forEach((it) => {
    const box = el('div', { className: 'act-stat-card' });
    box.appendChild(el('span', { className: 'act-stat-k' }, it.k));
    box.appendChild(el('span', { className: 'act-stat-v mono' }, it.v));
    stats.appendChild(box);
  });
  dash.appendChild(stats);

  if (Array.isArray(progress.milestones) && progress.milestones.length > 0) {
    const mWrap = el('div', { className: 'act-badges-row' });
    progress.milestones.forEach((m) => mWrap.appendChild(el('span', { className: 'act-milestone' }, `★ ${m}`)));
    dash.appendChild(mWrap);
  }

  const insights = el('div', { className: 'act-insights-row' });
  if (progress.strengths?.length) {
    insights.appendChild(
      el('div', { className: 'act-insight is-ok' }, `${S.strengthsLabel}: ${progress.strengths.join(', ')}`),
    );
  }
  if (progress.needs_improvement?.length) {
    insights.appendChild(
      el('div', { className: 'act-insight is-warn' }, `${S.improveLabel}: ${progress.needs_improvement.join(', ')}`),
    );
  }
  if (progress.recommended_next_activity?.reason) {
    insights.appendChild(
      el('div', { className: 'act-insight is-info' }, `${S.nextRecLabel}: ${progress.recommended_next_activity.reason}`),
    );
  }
  if (insights.childNodes.length > 0) dash.appendChild(insights);

  container.appendChild(dash);
}

/**
 * Render the full interactive Activity Workspace.
 */
export function renderActivityWorkspace(container, result, strings = {}, langCode = 'en', opts = {}) {
  if (!container) return;
  container.innerHTML = '';
  if (!result || !Array.isArray(result.activities) || result.activities.length === 0) return;

  const S = {
    badgeAi: 'AI Practice',
    badgeOffline: 'Offline Practice',
    checkBtn: 'Check Answer',
    retryBtn: 'Try Again',
    nextBtn: 'Next Activity',
    prevBtn: 'Previous',
    restartBtn: 'Restart Set',
    hintBtn: 'Show Hint',
    hintLabel: 'Hint',
    explanationLabel: 'Explanation',
    dashboardTitle: 'Your Learning Progress',
    levelLabel: 'Level',
    statCompleted: 'Completed',
    statAccuracy: 'Accuracy',
    statScore: 'Score',
    statStreak: 'Streak',
    strengthsLabel: 'Strengths',
    improveLabel: 'Needs Practice',
    nextRecLabel: 'Recommended Next',
    activityLabel: 'Activity',
    multiValidNote: 'More than one valid approach is accepted here.',
    upLabel: 'Move up',
    downLabel: 'Move down',
    selectPrompt: 'Select…',
    goalLabel: 'Target Goal',
    currentLabel: 'Current Value',
    ...strings,
  };

  const sessionId = getSessionId();
  const activities = result.activities;
  let currentIndex = 0;
  let attemptsMap = new Map();
  let lastProgress = opts.initialProgress || null;

  const card = el('div', { className: 'act-card' });

  // Top Header
  const header = el('div', { className: 'act-header' });
  const badges = el('div', { className: 'act-badges' });
  if (result.subject) badges.appendChild(el('span', { className: 'act-pill is-subject' }, result.subject));
  badges.appendChild(
    el(
      'span',
      { className: result.generation_mode === 'ai' ? 'act-pill is-ai' : 'act-pill is-offline' },
      result.generation_mode === 'ai' ? S.badgeAi : S.badgeOffline,
    ),
  );
  header.appendChild(badges);
  header.appendChild(el('h2', { className: 'act-main-title' }, `${result.topic} — Practice Activities`));
  if (result.selection_reason) header.appendChild(el('p', { className: 'act-sub' }, result.selection_reason));
  card.appendChild(header);

  // Progress bar across this set
  const progWrap = el('div', { className: 'act-progress-wrap' });
  const progMeta = el('div', { className: 'act-progress-meta' });
  const progFill = el('div', { className: 'act-progress-fill' });
  const progTrack = el('div', { className: 'act-progress-track' });
  progTrack.appendChild(progFill);
  progWrap.appendChild(progMeta);
  progWrap.appendChild(progTrack);
  card.appendChild(progWrap);

  // Active activity container + Feedback + Controls
  const stage = el('div', { className: 'act-stage' });
  const feedbackBox = el('div', { className: 'act-feedback', hidden: true, 'aria-live': 'polite' });
  const navRow = el('div', { className: 'act-nav-row' });
  const dashBox = el('div', { className: 'act-dash-wrap' });

  card.appendChild(stage);
  card.appendChild(feedbackBox);
  card.appendChild(navRow);
  card.appendChild(dashBox);
  container.appendChild(card);

  // Load initial progress from backend if not supplied
  if (!lastProgress && typeof fetch === 'function') {
    fetch(`/api/activity/progress?sessionId=${encodeURIComponent(sessionId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (p) {
          lastProgress = p;
          renderDashboard(dashBox, lastProgress, S);
        }
      })
      .catch(() => {});
  } else if (lastProgress) {
    renderDashboard(dashBox, lastProgress, S);
  }

  function renderActive() {
    const act = activities[currentIndex];
    const pct = Math.round(((currentIndex + 1) / activities.length) * 100);
    progMeta.textContent = `${S.activityLabel} ${currentIndex + 1} / ${activities.length} · ${act.activity_type.replace(/_/g, ' ')} · ${act.difficulty}`;
    progFill.style.width = `${pct}%`;

    stage.innerHTML = '';
    feedbackBox.hidden = true;
    feedbackBox.innerHTML = '';

    // Activity Title & Meta
    const topMeta = el('div', { className: 'act-item-meta' });
    topMeta.appendChild(el('span', { className: 'act-pill is-type' }, act.activity_type.replace(/_/g, ' ')));
    topMeta.appendChild(el('span', { className: 'act-pill is-level' }, act.difficulty));
    topMeta.appendChild(el('span', { className: 'act-pill' }, `${act.scoring?.points || 10} pts`));
    stage.appendChild(topMeta);

    stage.appendChild(el('h3', { className: 'act-item-title' }, localized(act, 'title', langCode)));
    stage.appendChild(el('p', { className: 'act-item-inst' }, localized(act, 'instructions', langCode)));
    stage.appendChild(el('p', { className: 'act-item-prompt' }, act.prompt));

    if (act.code_snippet) {
      const pre = el('pre', { className: 'act-code-block' });
      pre.appendChild(el('code', {}, act.code_snippet));
      stage.appendChild(pre);
    }

    if (act.activity_type === 'scenario' && (act.valid_option_indices?.length || 0) > 1) {
      stage.appendChild(el('div', { className: 'act-fair-note' }, `ℹ ${S.multiValidNote}`));
    }

    // Response getter function returned by each widget builder
    let getResponse = () => null;
    const widgetBox = el('div', { className: 'act-widget' });

    if (act.activity_type === 'mcq_single' || act.activity_type === 'scenario' || (act.activity_type === 'puzzle' && act.options?.length) || (act.activity_type === 'problem_solving' && act.options?.length && act.expected_numeric === null)) {
      let chosen = null;
      const list = el('div', { className: 'act-options' });
      (act.options || []).forEach((optText, i) => {
        const btn = el('button', { type: 'button', className: 'act-opt-btn', 'aria-pressed': 'false' });
        btn.appendChild(el('span', { className: 'act-opt-letter' }, String.fromCharCode(65 + i)));
        btn.appendChild(el('span', {}, optText));
        btn.addEventListener('click', () => {
          chosen = i;
          list.querySelectorAll('.act-opt-btn').forEach((b, bi) => {
            const on = bi === i;
            b.classList.toggle('is-selected', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
        });
        list.appendChild(btn);
      });
      widgetBox.appendChild(list);
      getResponse = () => chosen;
    } else if (act.activity_type === 'mcq_multi') {
      const picked = new Set();
      const list = el('div', { className: 'act-options' });
      (act.options || []).forEach((optText, i) => {
        const btn = el('button', { type: 'button', className: 'act-opt-btn', 'aria-pressed': 'false' });
        btn.appendChild(el('span', { className: 'act-opt-check' }, '☐'));
        btn.appendChild(el('span', {}, optText));
        btn.addEventListener('click', () => {
          if (picked.has(i)) picked.delete(i);
          else picked.add(i);
          const on = picked.has(i);
          btn.classList.toggle('is-selected', on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
          btn.querySelector('.act-opt-check').textContent = on ? '☑' : '☐';
        });
        list.appendChild(btn);
      });
      widgetBox.appendChild(list);
      getResponse = () => [...picked];
    } else if (act.activity_type === 'fill_blank') {
      const values = {};
      const blankMeta = new Map((act.blanks || []).map((b) => [b.id, b]));
      const line = el('div', { className: 'act-blank-sentence' });
      const parts = String(act.template_text || '').split(/(\{\{[^}]+\}\})/g);
      for (const part of parts) {
        const m = part.match(/^\{\{([^}]+)\}\}$/);
        if (m && blankMeta.has(m[1].trim())) {
          const id = m[1].trim();
          const b = blankMeta.get(id);
          const input = el('input', {
            type: 'text',
            className: 'act-blank-input',
            placeholder: b.placeholder || id,
            'aria-label': `Blank ${id}`,
          });
          input.addEventListener('input', () => {
            values[id] = input.value;
          });
          line.appendChild(input);
        } else if (part) {
          line.appendChild(document.createTextNode(part));
        }
      }
      widgetBox.appendChild(line);
      getResponse = () => ({ ...values });
    } else if (act.activity_type === 'matching') {
      const pairs = act.pairs || [];
      const rightOptions = shuffleCopy(pairs.map((p) => p.right));
      const selections = {};
      const grid = el('div', { className: 'act-match-grid' });
      pairs.forEach((p) => {
        const row = el('div', { className: 'act-match-row' });
        row.appendChild(el('span', { className: 'act-match-left' }, p.left));
        row.appendChild(el('span', { className: 'act-match-arrow', 'aria-hidden': 'true' }, '→'));
        const sel = el('select', { className: 'select-input act-match-select', 'aria-label': `Match for ${p.left}` });
        sel.appendChild(el('option', { value: '' }, S.selectPrompt));
        rightOptions.forEach((r) => sel.appendChild(el('option', { value: r }, r)));
        sel.addEventListener('change', () => {
          selections[p.id] = sel.value;
        });
        row.appendChild(sel);
        grid.appendChild(row);
      });
      widgetBox.appendChild(grid);
      getResponse = () => ({ ...selections });
    } else if (act.activity_type === 'ordering') {
      const currentOrder = (act.items || []).slice();
      const list = el('div', { className: 'act-order-list' });
      let dragIdx = -1;

      function renderOrderRows() {
        list.innerHTML = '';
        currentOrder.forEach((txt, i) => {
          const row = el('div', { className: 'act-order-row', draggable: 'true' });
          row.appendChild(el('span', { className: 'act-order-num mono' }, `${i + 1}.`));
          row.appendChild(el('span', { className: 'act-order-label' }, txt));
          const btns = el('div', { className: 'act-order-btns' });
          const up = el('button', { type: 'button', className: 'btn-quiet act-move-btn', 'aria-label': S.upLabel }, '↑');
          const dn = el('button', { type: 'button', className: 'btn-quiet act-move-btn', 'aria-label': S.downLabel }, '↓');
          up.disabled = i === 0;
          dn.disabled = i === currentOrder.length - 1;
          up.addEventListener('click', () => {
            [currentOrder[i - 1], currentOrder[i]] = [currentOrder[i], currentOrder[i - 1]];
            renderOrderRows();
          });
          dn.addEventListener('click', () => {
            [currentOrder[i + 1], currentOrder[i]] = [currentOrder[i], currentOrder[i + 1]];
            renderOrderRows();
          });
          btns.appendChild(up);
          btns.appendChild(dn);
          row.appendChild(btns);

          row.addEventListener('dragstart', () => {
            dragIdx = i;
            row.classList.add('is-dragging');
          });
          row.addEventListener('dragend', () => row.classList.remove('is-dragging'));
          row.addEventListener('dragover', (e) => e.preventDefault());
          row.addEventListener('drop', (e) => {
            e.preventDefault();
            if (dragIdx >= 0 && dragIdx !== i) {
              const [moved] = currentOrder.splice(dragIdx, 1);
              currentOrder.splice(i, 0, moved);
              dragIdx = -1;
              renderOrderRows();
            }
          });
          list.appendChild(row);
        });
      }
      renderOrderRows();
      widgetBox.appendChild(list);
      getResponse = () => currentOrder.slice();
    } else if (act.activity_type === 'drag_drop_classify') {
      const categories = act.categories || [];
      const assigned = {};
      const list = el('div', { className: 'act-classify-list' });
      (act.cards || []).forEach((c) => {
        const row = el('div', { className: 'act-classify-row' });
        row.appendChild(el('span', { className: 'act-classify-label' }, c.label));
        const pillGroup = el('div', { className: 'act-classify-cats' });
        categories.forEach((cat) => {
          const b = el('button', { type: 'button', className: 'act-cat-btn', 'aria-pressed': 'false' }, cat);
          b.addEventListener('click', () => {
            assigned[c.id] = cat;
            pillGroup.querySelectorAll('.act-cat-btn').forEach((x) => {
              const on = x.textContent === cat;
              x.classList.toggle('is-selected', on);
              x.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
          });
          pillGroup.appendChild(b);
        });
        row.appendChild(pillGroup);
        list.appendChild(row);
      });
      widgetBox.appendChild(list);
      getResponse = () => ({ ...assigned });
    } else if (act.activity_type === 'diagram_label') {
      const bank = act.label_bank || [];
      const picked = {};
      const grid = el('div', { className: 'act-match-grid' });
      (act.targets || []).forEach((t, i) => {
        const row = el('div', { className: 'act-match-row' });
        row.appendChild(el('span', { className: 'act-match-left' }, `[${i + 1}] ${t.clue}`));
        const sel = el('select', { className: 'select-input act-match-select', 'aria-label': t.clue });
        sel.appendChild(el('option', { value: '' }, S.selectPrompt));
        bank.forEach((lbl) => sel.appendChild(el('option', { value: lbl }, lbl)));
        sel.addEventListener('change', () => {
          picked[t.id] = sel.value;
        });
        row.appendChild(sel);
        grid.appendChild(row);
      });
      widgetBox.appendChild(grid);
      getResponse = () => ({ ...picked });
    } else if (act.activity_type === 'simulation_challenge' && act.sim_challenge) {
      const cfg = act.sim_challenge;
      const vars = cfg.mini_variables || [];
      const curVals = {};
      vars.forEach((v) => { curVals[v.id] = v.default; });
      const compiled = cfg.formula ? compileNamedExpression(cfg.formula, vars.map((v) => v.id)) : null;

      const banner = el('div', { className: 'act-sim-goal' });
      banner.appendChild(el('strong', {}, `${S.goalLabel}: `));
      banner.appendChild(
        document.createTextNode(`${cfg.target_label} = ${cfg.target_value} ± ${cfg.tolerance}${cfg.unit ? ' ' + cfg.unit : ''}`),
      );
      widgetBox.appendChild(banner);

      const liveEl = el('div', { className: 'act-sim-live mono' });
      const updateLive = () => {
        const val = compiled ? compiled(curVals) : NaN;
        liveEl.textContent = `${S.currentLabel}: ${Number.isFinite(val) ? val.toFixed(2) : '—'}${cfg.unit ? ' ' + cfg.unit : ''}`;
      };
      vars.forEach((v) => {
        const row = el('div', { className: 'simws-ctrl-row' });
        const lr = el('div', { className: 'simws-ctrl-label-row' });
        lr.appendChild(el('label', { className: 'simws-ctrl-label' }, v.label));
        const badge = el('span', { className: 'simws-ctrl-val mono' }, `${v.default} ${v.unit || ''}`);
        lr.appendChild(badge);
        row.appendChild(lr);
        const range = el('input', {
          type: 'range',
          className: 'simws-slider',
          min: v.min,
          max: v.max,
          step: v.step,
          value: v.default,
        });
        range.addEventListener('input', () => {
          curVals[v.id] = Number(range.value);
          badge.textContent = `${curVals[v.id]} ${v.unit || ''}`;
          updateLive();
        });
        row.appendChild(range);
        widgetBox.appendChild(row);
      });
      widgetBox.appendChild(liveEl);
      updateLive();
      getResponse = () => ({ ...curVals });
    } else {
      // problem_solving / open puzzle input
      const input = el('input', {
        type: act.expected_numeric !== null && act.expected_numeric !== undefined ? 'number' : 'text',
        step: 'any',
        className: 'act-text-input',
        placeholder: act.expected_numeric !== null && act.expected_numeric !== undefined ? 'Enter numeric answer…' : 'Type your answer…',
      });
      widgetBox.appendChild(input);
      getResponse = () => input.value;
    }

    stage.appendChild(widgetBox);

    // Optional pre-submit hint toggle
    const hintBox = el('div', { className: 'act-hint-box', hidden: true }, `💡 ${S.hintLabel}: ${act.hint}`);
    const hintBtn = el('button', { type: 'button', className: 'btn-quiet act-hint-btn' }, S.hintBtn);
    hintBtn.addEventListener('click', () => { hintBox.hidden = !hintBox.hidden; });

    // Submit & Check button
    const checkBtn = el('button', { type: 'button', className: 'btn btn-primary act-check-btn' }, S.checkBtn);
    const actionsRow = el('div', { className: 'act-actions-row' });
    actionsRow.appendChild(checkBtn);
    actionsRow.appendChild(hintBtn);
    stage.appendChild(actionsRow);
    stage.appendChild(hintBox);

    checkBtn.addEventListener('click', async () => {
      const attemptNum = (attemptsMap.get(act.activity_id) || 0) + 1;
      attemptsMap.set(act.activity_id, attemptNum);
      checkBtn.disabled = true;

      try {
        const resp = await fetch('/api/activity/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            activity: act,
            response: getResponse(),
            attemptNumber: attemptNum,
            currentDifficulty: lastProgress?.current_difficulty || act.difficulty,
          }),
        });
        if (!resp.ok) throw new Error('Evaluation failed');
        const evalRes = await resp.json();

        feedbackBox.hidden = false;
        feedbackBox.className = `act-feedback is-${evalRes.status}`;
        feedbackBox.innerHTML = '';
        feedbackBox.appendChild(
          el('div', { className: 'act-fb-head' }, `${evalRes.status === 'correct' ? '✅' : evalRes.status === 'partial' ? '🟡' : '🔄'} ${evalRes.feedback_title} (${evalRes.score}/${evalRes.max_score})`),
        );
        feedbackBox.appendChild(el('p', { className: 'act-fb-msg' }, evalRes.feedback_message));

        if (evalRes.hint) {
          feedbackBox.appendChild(el('p', { className: 'act-fb-hint' }, `💡 ${S.hintLabel}: ${evalRes.hint}`));
        }
        if (Array.isArray(evalRes.details) && evalRes.details.length) {
          const ul = el('ul', { className: 'act-fb-details' });
          evalRes.details.forEach((d) => ul.appendChild(el('li', {}, d)));
          feedbackBox.appendChild(ul);
        }
        if (evalRes.difficulty_update?.changed) {
          feedbackBox.appendChild(
            el('div', { className: 'act-diff-badge' }, `🎯 ${evalRes.difficulty_update.reason}`),
          );
        }

        lastProgress = evalRes.progress;
        renderDashboard(dashBox, lastProgress, S);
      } catch {
        feedbackBox.hidden = false;
        feedbackBox.className = 'act-feedback is-incorrect';
        feedbackBox.textContent = 'Could not check answer right now. Please try again.';
      } finally {
        checkBtn.disabled = false;
      }
    });

    // Bottom Navigation
    navRow.innerHTML = '';
    const prev = el('button', { type: 'button', className: 'btn btn-quiet' }, S.prevBtn);
    const next = el('button', { type: 'button', className: 'btn btn-teal' }, S.nextBtn);
    const restart = el('button', { type: 'button', className: 'btn-quiet' }, S.restartBtn);
    prev.disabled = currentIndex === 0;
    next.disabled = currentIndex >= activities.length - 1;
    prev.addEventListener('click', () => {
      if (currentIndex > 0) {
        currentIndex--;
        renderActive();
      }
    });
    next.addEventListener('click', () => {
      if (currentIndex < activities.length - 1) {
        currentIndex++;
        renderActive();
      }
    });
    restart.addEventListener('click', () => {
      currentIndex = 0;
      attemptsMap = new Map();
      renderActive();
    });
    navRow.appendChild(prev);
    navRow.appendChild(next);
    navRow.appendChild(restart);
  }

  renderActive();
}
