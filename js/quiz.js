/**
 * LabTouch — Shared 5-Question Quiz Engine
 * Provides instant feedback with explicit text + symbols (not color alone).
 * Does not collect or send any student data.
 */

const LETTERS = ['A', 'B', 'C', 'D'];

export function renderQuiz(container, questions, quizStrings, initialAnswers = null, onStateChange = null) {
  if (!container || !Array.isArray(questions)) return;

  const total = questions.length;
  const answers =
    Array.isArray(initialAnswers) && initialAnswers.length === total
      ? initialAnswers.slice()
      : new Array(total).fill(null);

  function getCounts() {
    let answered = 0;
    let score = 0;
    answers.forEach((picked, idx) => {
      if (picked !== null) {
        answered += 1;
        if (picked === questions[idx].correctIndex) score += 1;
      }
    });
    return { answered, score };
  }

  function buildMarkup() {
    const header = document.createElement('div');
    header.className = 'quiz-header';

    const titleWrap = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.className = 'quiz-title';
    h2.textContent = quizStrings.title;
    const sub = document.createElement('p');
    sub.className = 'quiz-subtitle';
    sub.textContent = quizStrings.subtitle;
    titleWrap.append(h2, sub);

    const scoreBar = document.createElement('div');
    scoreBar.className = 'quiz-score-bar tabular';
    scoreBar.setAttribute('aria-live', 'polite');

    const scoreText = document.createElement('span');
    scoreText.id = 'quiz-score-text';

    const resetTopBtn = document.createElement('button');
    resetTopBtn.type = 'button';
    resetTopBtn.className = 'btn-quiet';
    resetTopBtn.textContent = quizStrings.retryButton;
    resetTopBtn.addEventListener('click', resetQuiz);

    scoreBar.append(scoreText, resetTopBtn);
    header.append(titleWrap, scoreBar);

    const list = document.createElement('div');
    list.className = 'quiz-list';

    questions.forEach((q, qIndex) => {
      const card = document.createElement('article');
      card.className = 'quiz-card';
      card.dataset.qIndex = String(qIndex);

      const qNum = document.createElement('div');
      qNum.className = 'quiz-question-num tabular';
      qNum.textContent = `${quizStrings.questionPrefix} ${qIndex + 1} ${quizStrings.of} ${total}`;

      const qText = document.createElement('h3');
      qText.className = 'quiz-question-text';
      qText.textContent = q.question;

      const optionsWrap = document.createElement('div');
      optionsWrap.className = 'quiz-options';

      q.options.forEach((optText, oIndex) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-option';
        btn.dataset.oIndex = String(oIndex);

        const letter = document.createElement('span');
        letter.className = 'quiz-option-letter';
        letter.textContent = `${LETTERS[oIndex]}.`;

        const label = document.createElement('span');
        label.textContent = optText;

        btn.append(letter, label);
        btn.addEventListener('click', () => handleAnswer(qIndex, oIndex));
        optionsWrap.appendChild(btn);
      });

      const feedback = document.createElement('div');
      feedback.className = 'quiz-feedback';
      feedback.hidden = true;
      feedback.setAttribute('aria-live', 'polite');

      card.append(qNum, qText, optionsWrap, feedback);
      list.appendChild(card);

      if (answers[qIndex] !== null) {
        applyAnswerVisuals(card, q, qIndex, answers[qIndex]);
      }
    });

    const summary = document.createElement('div');
    summary.className = 'quiz-summary';
    summary.id = 'quiz-summary';
    summary.hidden = true;

    const summaryCopy = document.createElement('div');
    const summaryHeading = document.createElement('strong');
    summaryHeading.id = 'quiz-summary-heading';
    const summaryNote = document.createElement('div');
    summaryNote.id = 'quiz-summary-note';
    summaryNote.style.color = 'var(--text-secondary)';
    summaryNote.style.marginTop = '0.2rem';
    summaryCopy.append(summaryHeading, summaryNote);

    const retryBottomBtn = document.createElement('button');
    retryBottomBtn.type = 'button';
    retryBottomBtn.className = 'btn btn-primary';
    retryBottomBtn.textContent = quizStrings.retryButton;
    retryBottomBtn.addEventListener('click', resetQuiz);

    summary.append(summaryCopy, retryBottomBtn);

    container.innerHTML = '';
    container.append(header, list, summary);
    updateScoreUI();
  }

  function applyAnswerVisuals(card, q, qIndex, pickedIndex) {
    const isCorrect = pickedIndex === q.correctIndex;
    const buttons = card.querySelectorAll('.quiz-option');
    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      if (idx === q.correctIndex) {
        btn.classList.add('is-correct');
      } else if (idx === pickedIndex && !isCorrect) {
        btn.classList.add('is-wrong');
      }
    });

    const feedback = card.querySelector('.quiz-feedback');
    if (feedback) {
      feedback.hidden = false;
      feedback.classList.add(isCorrect ? 'is-correct' : 'is-wrong');

      const badge = isCorrect ? `✓ ${quizStrings.correctBadge}` : `✕ ${quizStrings.wrongBadge}`;
      const strong = document.createElement('strong');
      strong.textContent = `${badge}: `;

      const detail = document.createElement('span');
      if (isCorrect) {
        detail.textContent = q.explanation;
      } else {
        detail.textContent = `${quizStrings.answerPrefix} ${LETTERS[q.correctIndex]} (${q.options[q.correctIndex]}). ${q.explanation}`;
      }

      feedback.innerHTML = '';
      feedback.append(strong, detail);
    }
  }

  function handleAnswer(qIndex, pickedIndex) {
    if (answers[qIndex] !== null) return;
    answers[qIndex] = pickedIndex;

    const q = questions[qIndex];
    const card = container.querySelector(`.quiz-card[data-q-index="${qIndex}"]`);
    if (card) {
      applyAnswerVisuals(card, q, qIndex, pickedIndex);
    }

    if (typeof onStateChange === 'function') {
      onStateChange(answers.slice());
    }
    updateScoreUI();
  }

  function updateScoreUI() {
    const { answered, score } = getCounts();
    const scoreText = container.querySelector('#quiz-score-text');
    if (scoreText) {
      scoreText.textContent = `${quizStrings.scoreLabel}: ${score} / ${total}`;
    }

    const summary = container.querySelector('#quiz-summary');
    if (!summary) return;

    if (answered === total) {
      summary.hidden = false;
      const heading = container.querySelector('#quiz-summary-heading');
      const note = container.querySelector('#quiz-summary-note');
      if (heading) {
        heading.textContent = `${quizStrings.summaryAllDone} ${quizStrings.summaryScore} ${score} / ${total}`;
      }
      if (note) {
        if (score >= 4) {
          note.textContent = quizStrings.encouragementHigh;
        } else if (score >= 2) {
          note.textContent = quizStrings.encouragementMid;
        } else {
          note.textContent = quizStrings.encouragementLow;
        }
      }
    } else {
      summary.hidden = true;
    }
  }

  function resetQuiz() {
    answers.fill(null);
    if (typeof onStateChange === 'function') {
      onStateChange(answers.slice());
    }
    buildMarkup();
  }

  buildMarkup();
  return { getAnswers: () => answers.slice() };
}
