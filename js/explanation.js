/**
 * LabTouch — Universal Explanation Viewer Component
 * Renders structured ExplanationResult JSON cleanly for school students:
 * - Clear heading hierarchy & colorful section cards (never a wall of text)
 * - Highlighted key terms, formatted formulas, copyable code blocks & tables
 * - Expandable accordions for detailed sections, mistakes & visual references
 * - Interactive Knowledge Check reveal cards
 * - Inline student-level (Beginner/Intermediate/Advanced) & language selectors
 *
 * Strictly XSS-safe: uses textContent / DOM creation (zero innerHTML for AI text).
 */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

export function renderExplanation(container, result, strings, callbacks = {}) {
  if (!container || !result || !result.explanation) return;

  const E = result.explanation;
  const S = strings;
  const root = el('div', 'exp-shell');

  // --- Header with Topic, Badges, Level & Language controls ---
  const header = el('div', 'exp-header');
  const titleGroup = el('div', 'exp-title-group');
  const metaRow = el('div', 'viewer-meta-row');
  if (result.subject) metaRow.appendChild(el('span', 'viewer-meta', result.subject));
  metaRow.appendChild(
    el(
      'span',
      `source-badge ${result.generation_mode === 'ai' ? 'is-ai' : ''}`,
      result.generation_mode === 'ai' ? S.badgeAi : S.badgeOffline,
    ),
  );
  titleGroup.append(metaRow, el('h2', 'viewer-title', result.topic));

  const controls = el('div', 'exp-controls');
  const levelSelect = el('select', 'select-input exp-mini-select');
  levelSelect.setAttribute('aria-label', S.levelLabel);
  [
    ['beginner', S.levelBeginner],
    ['intermediate', S.levelIntermediate],
    ['advanced', S.levelAdvanced],
  ].forEach(([val, lbl]) => {
    const opt = el('option', '', lbl);
    opt.value = val;
    if (result.student_level === val) opt.selected = true;
    levelSelect.appendChild(opt);
  });

  const langSelect = el('select', 'select-input exp-mini-select');
  langSelect.setAttribute('aria-label', S.langLabel);
  [
    ['English', 'English'],
    ['Tamil', 'தமிழ் (Tamil)'],
  ].forEach(([val, lbl]) => {
    const opt = el('option', '', lbl);
    opt.value = val;
    if (String(result.language).toLowerCase() === val.toLowerCase()) opt.selected = true;
    langSelect.appendChild(opt);
  });

  const onRegen = () => {
    if (typeof callbacks.onChangeSettings === 'function') {
      callbacks.onChangeSettings({
        studentLevel: levelSelect.value,
        outputLanguage: langSelect.value,
      });
    }
  };
  levelSelect.addEventListener('change', onRegen);
  langSelect.addEventListener('change', onRegen);

  controls.append(levelSelect, langSelect);
  header.append(titleGroup, controls);
  root.appendChild(header);

  // Warnings banner (honest uncertainty / offline fallback notice)
  if (Array.isArray(result.warnings) && result.warnings.length > 0) {
    const warn = el('div', 'info-box exp-warn');
    result.warnings.forEach((w) => warn.appendChild(el('div', '', w)));
    root.appendChild(warn);
  }

  // Learning objectives strip
  if (Array.isArray(result.learning_objectives) && result.learning_objectives.length > 0) {
    const objBox = el('div', 'exp-objectives');
    objBox.appendChild(el('span', 'exp-eyebrow-sm', S.objectivesTitle));
    const ul = el('ul', 'exp-list');
    result.learning_objectives.forEach((o) => ul.appendChild(el('li', '', o)));
    objBox.appendChild(ul);
    root.appendChild(objBox);
  }

  // Top intro / definition / importance grid
  const topCards = [];
  if (E.introduction) topCards.push({ cls: 'exp-card-blue', label: S.introTitle, text: E.introduction });
  if (E.definition) topCards.push({ cls: 'exp-card-teal', label: S.definitionTitle, text: E.definition });
  if (E.importance) topCards.push({ cls: 'exp-card-amber', label: S.importanceTitle, text: E.importance });
  if (topCards.length > 0) {
    const grid = el('div', 'exp-card-grid');
    topCards.forEach((c) => {
      const card = el('article', `exp-card ${c.cls}`);
      card.append(el('h3', 'exp-card-heading', c.label), el('p', 'exp-body', c.text));
      grid.appendChild(card);
    });
    root.appendChild(grid);
  }

  // How it works
  if (E.how_it_works) {
    const hw = el('article', 'exp-panel');
    hw.append(el('h3', 'exp-panel-heading', S.howItWorksTitle), el('p', 'exp-body', E.how_it_works));
    root.appendChild(hw);
  }

  // Highlighted Key Terms
  if (Array.isArray(E.key_terms) && E.key_terms.length > 0) {
    const kt = el('article', 'exp-panel');
    kt.appendChild(el('h3', 'exp-panel-heading', S.keyTermsTitle));
    const wrap = el('div', 'exp-terms-grid');
    E.key_terms.forEach((t) => {
      const chip = el('div', 'exp-term-card');
      chip.append(el('strong', 'exp-term-name', t.term), el('span', 'exp-term-meaning', t.meaning));
      wrap.appendChild(chip);
    });
    kt.appendChild(wrap);
    root.appendChild(kt);
  }

  // Detailed expandable sections (formulas, code blocks, bullets, tables)
  if (Array.isArray(E.sections) && E.sections.length > 0) {
    const secWrap = el('div', 'exp-sections');
    E.sections.forEach((sec, idx) => {
      const details = document.createElement('details');
      details.className = 'exp-accordion';
      if (idx < 2) details.open = true;

      const summary = el('summary', 'exp-accordion-summary', sec.heading);
      details.appendChild(summary);

      const body = el('div', 'exp-accordion-body');
      if (sec.content) body.appendChild(el('p', 'exp-body', sec.content));

      if (Array.isArray(sec.formulas) && sec.formulas.length > 0) {
        const fBar = el('div', 'exp-formulas');
        sec.formulas.forEach((f) => fBar.appendChild(el('span', 'exp-formula-pill mono', f)));
        body.appendChild(fBar);
      }

      if (Array.isArray(sec.bullets) && sec.bullets.length > 0) {
        const ul = el('ul', 'exp-list');
        sec.bullets.forEach((b) => ul.appendChild(el('li', '', b)));
        body.appendChild(ul);
      }

      if (Array.isArray(sec.code_blocks) && sec.code_blocks.length > 0) {
        sec.code_blocks.forEach((cb) => {
          const box = el('div', 'exp-code-wrap');
          const bar = el('div', 'exp-code-bar');
          bar.appendChild(el('span', 'mono', cb.caption ? `${cb.language} · ${cb.caption}` : cb.language));
          const copyBtn = el('button', 'exp-copy-btn', S.copyCode);
          copyBtn.type = 'button';
          copyBtn.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(cb.code);
              copyBtn.textContent = S.copiedCode;
              setTimeout(() => {
                copyBtn.textContent = S.copyCode;
              }, 1600);
            } catch {
              copyBtn.textContent = S.copyCode;
            }
          });
          bar.appendChild(copyBtn);
          const pre = el('pre', 'exp-pre');
          pre.appendChild(el('code', 'mono', cb.code));
          box.append(bar, pre);
          body.appendChild(box);
        });
      }

      if (sec.table && Array.isArray(sec.table.headers) && sec.table.headers.length > 0) {
        const tWrap = el('div', 'exp-table-wrap');
        const table = el('table', 'exp-table');
        if (sec.table.caption) table.appendChild(el('caption', '', sec.table.caption));
        const thead = document.createElement('thead');
        const hr = document.createElement('tr');
        sec.table.headers.forEach((h) => hr.appendChild(el('th', '', h)));
        thead.appendChild(hr);
        const tbody = document.createElement('tbody');
        sec.table.rows.forEach((row) => {
          const tr = document.createElement('tr');
          row.forEach((cell) => tr.appendChild(el('td', '', cell)));
          tbody.appendChild(tr);
        });
        table.append(thead, tbody);
        tWrap.appendChild(table);
        body.appendChild(tWrap);
      }

      details.appendChild(body);
      secWrap.appendChild(details);
    });
    root.appendChild(secWrap);
  }

  // Step-by-step ordered stages
  if (Array.isArray(E.step_by_step) && E.step_by_step.length > 0) {
    const stepBox = el('article', 'exp-panel');
    stepBox.appendChild(el('h3', 'exp-panel-heading', S.stepsTitle));
    const ol = el('ol', 'exp-steps');
    E.step_by_step.forEach((st) => {
      const li = el('li', 'exp-step-item');
      li.appendChild(el('span', 'exp-step-num tabular', st.step));
      const copy = el('div', 'exp-step-copy');
      copy.append(el('strong', '', st.title), el('p', 'exp-body', st.description));
      li.appendChild(copy);
      ol.appendChild(li);
    });
    stepBox.appendChild(ol);
    root.appendChild(stepBox);
  }

  // Real-world examples
  if (Array.isArray(E.real_world_examples) && E.real_world_examples.length > 0) {
    const exBox = el('article', 'exp-panel');
    exBox.appendChild(el('h3', 'exp-panel-heading', S.examplesTitle));
    const grid = el('div', 'exp-card-grid');
    E.real_world_examples.forEach((ex) => {
      const card = el('div', 'exp-example-card');
      card.append(el('strong', '', ex.title), el('p', 'exp-body', ex.description));
      grid.appendChild(card);
    });
    exBox.appendChild(grid);
    root.appendChild(exBox);
  }

  // Important points
  if (Array.isArray(E.important_points) && E.important_points.length > 0) {
    const imp = el('article', 'exp-panel exp-important');
    imp.appendChild(el('h3', 'exp-panel-heading', S.importantTitle));
    const ul = el('ul', 'exp-list');
    E.important_points.forEach((p) => ul.appendChild(el('li', '', p)));
    imp.appendChild(ul);
    root.appendChild(imp);
  }

  // Common mistakes (collapsible)
  if (Array.isArray(E.common_mistakes) && E.common_mistakes.length > 0) {
    const det = document.createElement('details');
    det.className = 'exp-accordion exp-mistakes';
    det.open = true;
    det.appendChild(el('summary', 'exp-accordion-summary', S.mistakesTitle));
    const body = el('div', 'exp-accordion-body');
    E.common_mistakes.forEach((cm) => {
      const row = el('div', 'exp-mistake-row');
      row.append(
        el('div', 'exp-mistake-bad', `✕ ${cm.mistake}`),
        el('div', 'exp-mistake-good', `✓ ${cm.correction}`),
      );
      body.appendChild(row);
    });
    det.appendChild(body);
    root.appendChild(det);
  }

  // Summary
  if (E.summary) {
    const sum = el('article', 'exp-summary');
    sum.append(el('h3', 'exp-panel-heading', S.summaryTitle), el('p', 'exp-body', E.summary));
    root.appendChild(sum);
  }

  // Knowledge Check with revealable hints & answers
  if (Array.isArray(result.knowledge_check) && result.knowledge_check.length > 0) {
    const kc = el('article', 'exp-panel');
    kc.appendChild(el('h3', 'exp-panel-heading', S.knowledgeCheckTitle));
    const list = el('div', 'exp-kc-list');
    result.knowledge_check.forEach((item, idx) => {
      const card = el('div', 'exp-kc-card');
      card.append(
        el('span', 'quiz-question-num tabular', `${S.checkPrefix} ${idx + 1}`),
        el('p', 'exp-kc-q', item.question),
      );
      const actions = el('div', 'exp-kc-actions');
      if (item.hint) {
        const hintEl = el('p', 'exp-kc-hint', `Hint: ${item.hint}`);
        hintEl.hidden = true;
        const hintBtn = el('button', 'btn-quiet', S.showHint);
        hintBtn.type = 'button';
        hintBtn.addEventListener('click', () => {
          hintEl.hidden = !hintEl.hidden;
        });
        actions.appendChild(hintBtn);
        card.append(actions, hintEl);
      } else {
        card.appendChild(actions);
      }

      const ansEl = el('p', 'exp-kc-answer', item.answer);
      ansEl.hidden = true;
      const ansBtn = el('button', 'btn-quiet', S.showAnswer);
      ansBtn.type = 'button';
      ansBtn.addEventListener('click', () => {
        ansEl.hidden = !ansEl.hidden;
        ansBtn.textContent = ansEl.hidden ? S.showAnswer : S.hideAnswer;
      });
      actions.appendChild(ansBtn);
      card.appendChild(ansEl);
      list.appendChild(card);
    });
    kc.appendChild(list);
    root.appendChild(kc);
  }

  // Visual references prepared for future engines (collapsible)
  if (Array.isArray(result.visual_references) && result.visual_references.length > 0) {
    const vr = document.createElement('details');
    vr.className = 'exp-accordion';
    vr.appendChild(el('summary', 'exp-accordion-summary', S.visualRefsTitle));
    const body = el('div', 'exp-accordion-body exp-vr-grid');
    result.visual_references.forEach((ref) => {
      const card = el('div', 'exp-vr-card');
      card.append(
        el('span', 'explore-badge', ref.method.replace(/_/g, ' ')),
        el('strong', '', ref.title),
        el('p', 'exp-body', ref.context),
      );
      if (Array.isArray(ref.variables_or_dates) && ref.variables_or_dates.length > 0) {
        const pills = el('div', 'exp-formulas');
        ref.variables_or_dates.forEach((v) => pills.appendChild(el('span', 'exp-formula-pill mono', v)));
        card.appendChild(pills);
      }
      body.appendChild(card);
    });
    vr.appendChild(body);
    root.appendChild(vr);
  }

  container.innerHTML = '';
  container.appendChild(root);
}
