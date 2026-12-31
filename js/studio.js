/**
 * LabTouch — Universal Upload-to-Simulator Studio (English & Tamil)
 * Supports BOTH:
 *   1. Online AI Mode: calls POST /api/generate-simulator (PDF, images, text, custom edits)
 *   2. Offline Local Mode: runs built-in simulators from js/local-simulators.js with zero API
 * Generated simulators run strictly inside <iframe sandbox="allow-scripts">.
 * Recent history is saved locally in localStorage (no login or backend DB).
 */

import { getCurrentLangCode, getLang, setCurrentLangCode } from './i18n.js';
import { renderQuiz } from './quiz.js';
import { renderExplanation } from './explanation.js';
import { renderVisualWorkspace } from './visuals/viewer.js';
import { renderSequencePlayer } from './sequence/player.js';
import { renderSimulationWorkspace } from './simulation/workspace.js';
import { renderActivityWorkspace } from './activity/workspace.js';
import { renderVideoPlayer } from './video/player.js';
import { getStudentId, renderAssessmentWorkspace } from './assessment/workspace.js';
import { renderStudentDashboard } from './workspace/dashboard.js';
import { openUnifiedWorkspace } from './workspace/unified.js';
import { buildDynamicSections } from './workspace/planner.js';
import { initPlayfulInteractions } from './playful.js';
import { generateLocalSimulator } from './local-simulators.js';

let langCode = getCurrentLangCode();
let L = getLang(langCode);

const STORAGE_KEY = 'labtouch_saved_simulators_v1';
const STORAGE_MODE = 'labtouch_mode_pref';
const MAX_SAVED = 6;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const TEXT_ACCEPT = '.txt,.md,.csv,text/plain,text/markdown,text/csv';
const IMAGE_ACCEPT = '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';
const PDF_ACCEPT = '.pdf,application/pdf';

let aiAvailable = false;
let aiProviderName = '';
let aiSupportsPdf = false;
let aiSupportsImages = false;
let activeMode = 'offline'; // 'ai' | 'offline'
let selectedFile = null; // { name, mimeType, size, textContent?, dataBase64?, isBinary }
let currentSim = null;
let currentExplanation = null;
let currentExplainContext = null; // { topicText, concept, teachingPlan, studentLevel, outputLanguage }
let currentVisual = null;
let currentSequence = null;
let currentSimWorkspace = null;
let currentActivitySet = null;
let currentVideoPlan = null;
let currentAssessment = null;
let currentAssessmentState = null;
let currentUnifiedSession = null;
let currentQuizAnswers = null;
let lastSimError = '';
let loadingTimer = null;
let isBusy = false;

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExt(name) {
  const parts = String(name || '').toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
}

function guessMime(file) {
  if (file.type) return file.type;
  const ext = getFileExt(file.name);
  const map = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
  };
  return map[ext] || '';
}

function isBinaryMime(mime, ext) {
  return (
    mime === 'application/pdf' ||
    mime === 'image/png' ||
    mime === 'image/jpeg' ||
    mime === 'image/webp' ||
    ['pdf', 'png', 'jpg', 'jpeg', 'webp'].includes(ext)
  );
}

function isTextMime(mime, ext) {
  return (
    mime.startsWith('text/plain') ||
    mime.startsWith('text/markdown') ||
    mime.startsWith('text/csv') ||
    ['txt', 'md', 'csv'].includes(ext)
  );
}

// Preserve Unicode letters (including Tamil script) for downloaded filenames
function sanitizeFileSlug(title) {
  const cleaned = String(title || 'labtouch-simulator')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'labtouch-simulator';
}

// ---------------- Mode Detection (AI vs Offline) ----------------
function readModePref() {
  try {
    return localStorage.getItem(STORAGE_MODE);
  } catch {
    return null;
  }
}

function saveModePref(mode) {
  try {
    localStorage.setItem(STORAGE_MODE, mode);
  } catch {
    // Ignore storage restrictions
  }
}

function updateModeUI() {
  const toggleBtn = document.getElementById('mode-toggle');
  const labelEl = document.getElementById('mode-label');
  const hintEl = document.getElementById('mode-hint');
  const fileInput = document.getElementById('file-input');
  const repairBtn = document.getElementById('sim-repair-btn');

  const isAi = activeMode === 'ai' && aiAvailable;
  const providerDisplay = aiProviderName
    ? aiProviderName.charAt(0).toUpperCase() + aiProviderName.slice(1)
    : 'AI';
  const acceptList = [TEXT_ACCEPT];
  if (isAi && aiSupportsPdf) acceptList.push(PDF_ACCEPT);
  if (isAi && aiSupportsImages) acceptList.push(IMAGE_ACCEPT);

  if (toggleBtn) {
    toggleBtn.classList.toggle('is-ai', isAi);
    toggleBtn.classList.toggle('is-offline', !isAi);
    toggleBtn.setAttribute('aria-pressed', isAi ? 'true' : 'false');
    toggleBtn.title = aiAvailable
      ? isAi
        ? L.studio.modeUseOffline
        : L.studio.modeUseAi
      : L.studio.modeHintOffline;
  }
  if (labelEl) {
    labelEl.textContent = isAi ? `${L.studio.modeAiOn} · ${providerDisplay}` : L.studio.modeOffline;
  }
  if (hintEl) {
    hintEl.hidden = false;
    hintEl.textContent = isAi
      ? L.studio.modeHintAi.replace('{provider}', providerDisplay)
      : L.studio.modeHintOffline;
  }
  if (fileInput) {
    fileInput.setAttribute('accept', acceptList.join(','));
  }
  setText(
    'dropzone-sub',
    isAi
      ? aiSupportsPdf
        ? L.studio.dropSubAi
        : aiSupportsImages
          ? 'Supports PNG, JPG, WebP, TXT, MD, or CSV (max 10 MB)'
          : L.studio.dropSub
      : L.studio.dropSub,
  );
  setText('loading-note', isAi ? L.studio.loadingNoteAi : L.studio.loadingNote);

  if (repairBtn) {
    repairBtn.hidden = !(isAi && lastSimError);
  }
}

async function detectBackendCapabilities() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch('/api/health', { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) throw new Error('health check failed');
    const data = await resp.json();
    aiAvailable = Boolean(data && data.aiEnabled);
    aiProviderName = typeof data?.provider === 'string' ? data.provider : '';
    aiSupportsPdf = Boolean(data && data.supportsPdf);
    aiSupportsImages = Boolean(data && data.supportsImages);
    const pref = readModePref();
    if (aiAvailable && pref !== 'offline') {
      activeMode = 'ai';
    } else {
      activeMode = 'offline';
    }
  } catch {
    aiAvailable = false;
    aiProviderName = '';
    aiSupportsPdf = false;
    aiSupportsImages = false;
    activeMode = 'offline';
  }
  updateModeUI();
}

function handleModeToggle() {
  if (!aiAvailable) {
    // Re-check backend health in case user just started server or added key
    setText('mode-label', L.studio.modeChecking);
    detectBackendCapabilities();
    return;
  }
  activeMode = activeMode === 'ai' ? 'offline' : 'ai';
  saveModePref(activeMode);

  // If switching to offline while a binary file is selected, clear it cleanly
  if (activeMode === 'offline' && selectedFile?.isBinary) {
    selectedFile = null;
    const fileInput = document.getElementById('file-input');
    if (fileInput) fileInput.value = '';
    updateFileUI();
    showStudioError(L.studio.errorFileType);
  } else {
    showStudioError('');
  }
  updateModeUI();
}

// ---------------- Saved History (localStorage only) ----------------
function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSaved(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_SAVED)));
    return true;
  } catch {
    showStudioError(L.studio.errorStorageQuota);
    return false;
  }
}

function saveSimulatorToDevice(sim) {
  const existing = loadSaved().filter((item) => item.id !== sim.id);
  const entry = { ...sim, savedAt: new Date().toLocaleDateString() };
  persistSaved([entry, ...existing].slice(0, MAX_SAVED));
  renderSavedList();
}

function renderSavedList() {
  const list = loadSaved();
  const emptyEl = document.getElementById('saved-empty');
  const gridEl = document.getElementById('saved-grid');
  const clearBtn = document.getElementById('clear-saved-btn');

  if (!emptyEl || !gridEl || !clearBtn) return;

  gridEl.innerHTML = '';
  if (list.length === 0) {
    emptyEl.hidden = false;
    clearBtn.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  clearBtn.hidden = false;

  list.forEach((item) => {
    const card = document.createElement('article');
    card.className = 'saved-card';

    const meta = document.createElement('div');
    meta.className = 'saved-card-meta';
    const origin = item.origin === 'ai' ? L.viewer.badgeAi : L.viewer.badgeLocal;
    meta.textContent = `${item.subject} · ${item.gradeLevel} · ${origin}${item.savedAt ? ` · ${item.savedAt}` : ''}`;

    const title = document.createElement('h3');
    title.className = 'saved-card-title';
    title.textContent = item.title;

    const summary = document.createElement('p');
    summary.className = 'saved-card-summary';
    summary.textContent = item.summary;

    const actions = document.createElement('div');
    actions.className = 'saved-card-actions';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn btn-primary';
    openBtn.style.minHeight = '40px';
    openBtn.style.padding = '0.4rem 0.95rem';
    openBtn.style.fontSize = '0.88rem';
    openBtn.textContent = L.saved.openBtn;
    openBtn.addEventListener('click', () => {
      currentQuizAnswers = null;
      displaySimulator(item, true);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-quiet';
    delBtn.textContent = L.saved.deleteBtn;
    delBtn.addEventListener('click', () => {
      const next = loadSaved().filter((s) => s.id !== item.id);
      persistSaved(next);
      renderSavedList();
    });

    actions.append(openBtn, delBtn);
    card.append(meta, title, summary, actions);
    gridEl.appendChild(card);
  });
}

// ---------------- File Upload Handling ----------------
function showStudioError(msg) {
  const el = document.getElementById('studio-error');
  if (!el) return;
  if (!msg) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.textContent = msg;
  el.hidden = false;
}

function showRefineError(msg) {
  const el = document.getElementById('refine-error');
  if (!el) return;
  if (!msg) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.textContent = msg;
  el.hidden = false;
}

function showRefineNotice(msg) {
  const el = document.getElementById('refine-notice');
  if (!el) return;
  if (!msg) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.textContent = msg;
  el.hidden = false;
}

function updateFileUI() {
  const dropzone = document.getElementById('dropzone');
  const selectedWrap = document.getElementById('file-selected');
  if (!dropzone || !selectedWrap) return;

  if (!selectedFile) {
    dropzone.hidden = false;
    selectedWrap.hidden = true;
    return;
  }

  dropzone.hidden = true;
  selectedWrap.hidden = false;
  setText('file-selected-name', selectedFile.name);
  setText('file-selected-meta', `${selectedFile.mimeType || 'file'} · ${formatBytes(selectedFile.size)}`);
}

function handlePickedFile(file) {
  if (!file) return;
  showStudioError('');

  const ext = getFileExt(file.name);
  const mime = guessMime(file);
  const isText = isTextMime(mime, ext);
  const isBin = isBinaryMime(mime, ext);
  const isAi = activeMode === 'ai' && aiAvailable;

  if (!isText && !isBin) {
    showStudioError(isAi ? L.studio.errorFileTypeAi : L.studio.errorFileType);
    return;
  }

  if (isBin && !isAi) {
    showStudioError(L.studio.errorFileType);
    return;
  }

  if (file.size > MAX_FILE_BYTES) {
    showStudioError(L.studio.errorFileSize);
    return;
  }

  const reader = new FileReader();
  if (isBin) {
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      selectedFile = {
        name: file.name,
        mimeType: mime,
        size: file.size,
        dataBase64: base64,
        isBinary: true,
      };
      updateFileUI();
    };
    reader.onerror = () => showStudioError(L.studio.errorFileTypeAi);
    reader.readAsDataURL(file);
  } else {
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      selectedFile = {
        name: file.name,
        mimeType: mime || 'text/plain',
        size: file.size,
        textContent: text,
        isBinary: false,
      };
      updateFileUI();
    };
    reader.onerror = () => showStudioError(L.studio.errorFileType);
    reader.readAsText(file);
  }
}

// ---------------- Loading State ----------------
function setLoading(active, isRefine = false) {
  isBusy = active;
  const buildBtn = document.getElementById('build-btn');
  const explainBtn = document.getElementById('explain-btn');
  const visualBtn = document.getElementById('visual-btn');
  const sequenceBtn = document.getElementById('sequence-btn');
  const refineBtn = document.getElementById('refine-btn');
  const loadingSection = document.getElementById('loading-section');

  if (buildBtn) {
    buildBtn.disabled = active;
    const buildBtnText = document.getElementById('build-btn-text');
    if (buildBtnText) buildBtnText.textContent = active && !isRefine ? L.studio.buildingButton : L.studio.buildButton;
    else buildBtn.textContent = active && !isRefine ? L.studio.buildingButton : L.studio.buildButton;
  }
  if (explainBtn) {
    explainBtn.disabled = active;
    explainBtn.textContent = active && !isRefine ? L.studio.explainingButton : L.studio.explainButton;
  }
  if (visualBtn) {
    visualBtn.disabled = active;
    visualBtn.textContent = active && !isRefine ? L.studio.visualingButton : L.studio.visualButton;
  }
  if (sequenceBtn) {
    sequenceBtn.disabled = active;
    sequenceBtn.textContent = active && !isRefine ? L.studio.sequencingButton : L.studio.sequenceButton;
  }
  if (refineBtn) {
    refineBtn.disabled = active;
    refineBtn.textContent = active && isRefine ? L.viewer.refiningBtn : L.viewer.refineBtn;
  }

  if (loadingTimer) {
    clearInterval(loadingTimer);
    loadingTimer = null;
  }

  if (loadingSection) {
    if (active) {
      loadingSection.hidden = false;
      let idx = 0;
      setText('loading-step', L.studio.loadingSteps[0]);
      loadingTimer = setInterval(() => {
        idx = (idx + 1) % L.studio.loadingSteps.length;
        setText('loading-step', L.studio.loadingSteps[idx]);
      }, 4200);
      if (!isRefine) {
        loadingSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } else {
      loadingSection.hidden = true;
    }
  }
}

// ---------------- Runtime Error Bridge from Sandboxed Iframe ----------------
function clearSimRuntimeError() {
  lastSimError = '';
  const banner = document.getElementById('sim-error-banner');
  const repairBtn = document.getElementById('sim-repair-btn');
  if (banner) banner.hidden = true;
  if (repairBtn) repairBtn.hidden = true;
}

function showSimRuntimeError(message) {
  lastSimError = String(message || 'Unknown error').slice(0, 260);
  const banner = document.getElementById('sim-error-banner');
  const repairBtn = document.getElementById('sim-repair-btn');
  setText('sim-error-heading', L.viewer.simRuntimeError);
  setText('sim-error-detail', lastSimError);
  if (banner) banner.hidden = false;
  if (repairBtn) {
    repairBtn.textContent = L.viewer.simRepairBtn;
    repairBtn.hidden = !(activeMode === 'ai' && aiAvailable);
  }
}

// ---------------- Render Generated Simulator ----------------
function displaySimulator(sim, shouldScroll = true) {
  currentSim = sim;
  clearSimRuntimeError();
  showRefineNotice('');
  showRefineError('');

  const viewer = document.getElementById('viewer-section');
  const quizSection = document.getElementById('quiz-section');
  const navQuiz = document.getElementById('nav-quiz');
  const iframe = document.getElementById('sim-iframe');
  const sourceBadge = document.getElementById('viewer-source-badge');

  if (viewer) viewer.hidden = false;
  if (navQuiz) navQuiz.hidden = !sim.questions || sim.questions.length === 0;

  setText('viewer-meta', `${sim.subject} · ${sim.gradeLevel}`);
  setText('viewer-title', sim.title);
  setText('viewer-summary', sim.summary);
  setText('sim-frame-label', sim.title);

  if (sourceBadge) {
    const isAi = sim.origin === 'ai';
    sourceBadge.hidden = false;
    sourceBadge.textContent = isAi ? L.viewer.badgeAi : L.viewer.badgeLocal;
    sourceBadge.classList.toggle('is-ai', isAi);
  }

  // Formulas bar
  const formulasBar = document.getElementById('formulas-bar');
  const formulasItems = document.getElementById('formulas-items');
  if (formulasBar && formulasItems) {
    formulasItems.innerHTML = '';
    if (Array.isArray(sim.formulas) && sim.formulas.length > 0) {
      formulasBar.hidden = false;
      sim.formulas.forEach((f) => {
        const span = document.createElement('span');
        span.textContent = f;
        formulasItems.appendChild(span);
      });
    } else {
      formulasBar.hidden = true;
    }
  }

  // Sandboxed iframe
  if (iframe) {
    iframe.setAttribute('title', sim.title || 'Interactive simulator');
    iframe.srcdoc = sim.simulatorHtml;
  }

  // Simplifications
  const simpBox = document.getElementById('simplifications-box');
  const simpList = document.getElementById('simplifications-list');
  if (simpBox && simpList) {
    simpList.innerHTML = '';
    if (Array.isArray(sim.simplifications) && sim.simplifications.length > 0) {
      simpBox.hidden = false;
      sim.simplifications.forEach((item) => {
        const li = document.createElement('li');
        li.textContent = item;
        simpList.appendChild(li);
      });
    } else {
      simpBox.hidden = true;
    }
  }

  // Shared quiz (preserves currentQuizAnswers if present)
  const quizRoot = document.getElementById('quiz-root');
  if (quizSection && quizRoot) {
    if (Array.isArray(sim.questions) && sim.questions.length > 0) {
      quizSection.hidden = false;
      renderQuiz(quizRoot, sim.questions, L.quiz, currentQuizAnswers, (updatedAnswers) => {
        currentQuizAnswers = updatedAnswers;
      });
    } else {
      quizSection.hidden = true;
      quizRoot.innerHTML = '';
    }
  }

  if (shouldScroll && viewer) {
    viewer.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ---------------- Backend AI Request Helper ----------------
async function callGenerateApi(payload) {
  const resp = await fetch('/api/generate-simulator', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  let data = null;
  try {
    data = await resp.json();
  } catch {
    // Non-JSON error body
  }
  if (!resp.ok) {
    throw new Error((data && data.error) || `Request failed (${resp.status})`);
  }
  return data;
}

// ---------------- Build & Refine ----------------
async function handleBuild(event) {
  event.preventDefault();
  if (isBusy) return;

  showStudioError('');
  const typedText = document.getElementById('topic-input')?.value.trim() || '';
  const textFileContent = selectedFile && !selectedFile.isBinary ? selectedFile.textContent?.trim() || '' : '';
  const combinedText = [typedText, textFileContent].filter(Boolean).join('\n\n');
  const hasBinaryFile = Boolean(selectedFile && selectedFile.isBinary && selectedFile.dataBase64);
  const gradeLevel = document.getElementById('grade-select')?.value || 'Class 9–10';
  const outputLanguage =
    document.getElementById('lang-select')?.value || (langCode === 'ta' ? 'Tamil' : 'English');

  if (!combinedText && !hasBinaryFile) {
    showStudioError(L.studio.errorEmpty);
    return;
  }

  const useAi = activeMode === 'ai' && aiAvailable;
  setLoading(true, false);
  currentQuizAnswers = null;

  try {
    if (useAi) {
      try {
        const payload = {
          topicText: combinedText,
          gradeLevel,
          outputLanguage,
        };
        if (hasBinaryFile) {
          payload.file = {
            name: selectedFile.name,
            mimeType: selectedFile.mimeType,
            dataBase64: selectedFile.dataBase64,
          };
        }
        const result = await callGenerateApi(payload);
        const sim = {
          id: `sim_${Date.now()}`,
          origin: 'ai',
          outputLanguage,
          sourceText: combinedText || selectedFile?.name || result.title,
          ...result,
        };
        saveSimulatorToDevice(sim);
        displaySimulator(sim, true);
        return;
      } catch (aiErr) {
        const reason = aiErr instanceof Error ? aiErr.message : 'unavailable';
        if (!combinedText) {
          // Binary PDF/image cannot fall back to local template engine
          showStudioError(reason);
          return;
        }
        showStudioError(L.studio.modeFallbackNotice.replace('{reason}', reason));
      }
    }

    const result = generateLocalSimulator({
      topicText: combinedText,
      gradeLevel,
      outputLanguage,
    });

    const sim = {
      id: `sim_${Date.now()}`,
      origin: 'local',
      outputLanguage,
      sourceText: combinedText,
      ...result,
    };
    saveSimulatorToDevice(sim);
    displaySimulator(sim, true);
  } catch (err) {
    showStudioError(err instanceof Error ? err.message : L.studio.errorGeneric);
  } finally {
    setLoading(false, false);
  }
}

async function runRefinement(refineInstruction) {
  if (isBusy || !currentSim || !refineInstruction) return;

  showRefineError('');
  showRefineNotice('');

  const outputLanguage =
    currentSim.outputLanguage ||
    document.getElementById('lang-select')?.value ||
    (langCode === 'ta' ? 'Tamil' : 'English');

  const useAi = activeMode === 'ai' && aiAvailable;

  if (!useAi) {
    showRefineNotice(L.viewer.refineOfflineNotice);
    return;
  }

  setLoading(true, true);
  try {
    const result = await callGenerateApi({
      topicText: currentSim.sourceText || currentSim.title || '',
      gradeLevel: currentSim.gradeLevel || 'Class 9–10',
      outputLanguage,
      refineInstruction,
      previousTitle: currentSim.title,
      previousSummary: currentSim.summary,
      previousHtml: currentSim.simulatorHtml,
    });

    const updated = {
      id: currentSim.id || `sim_${Date.now()}`,
      origin: 'ai',
      outputLanguage,
      sourceText: currentSim.sourceText || '',
      ...result,
    };
    currentQuizAnswers = null;
    const input = document.getElementById('refine-input');
    if (input) input.value = '';
    saveSimulatorToDevice(updated);
    displaySimulator(updated, true);
  } catch (err) {
    showRefineError(err instanceof Error ? err.message : L.studio.errorGeneric);
  } finally {
    setLoading(false, true);
  }
}

// ---------------- Structured Explanation Flow ----------------
async function requestExplanation({ topicText, studentLevel, outputLanguage, concept, teachingPlan }) {
  if (isBusy) return;
  showStudioError('');

  const useAi = activeMode === 'ai' && aiAvailable;
  setLoading(true, false);

  try {
    const resp = await fetch('/api/explanation/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topicText,
        concept,
        teachingPlan,
        studentLevel,
        outputLanguage,
        allowOfflineFallback: !useAi,
      }),
    });
    let data = null;
    try {
      data = await resp.json();
    } catch {
      // Ignore non-JSON
    }
    if (!resp.ok) {
      throw new Error((data && data.error) || `Request failed (${resp.status})`);
    }

    currentExplanation = data;
    currentExplainContext = { topicText, concept, teachingPlan, studentLevel, outputLanguage };

    const section = document.getElementById('explanation-section');
    const root = document.getElementById('explanation-root');
    if (section && root) {
      section.hidden = false;
      renderExplanation(root, data, L.explanation, {
        onChangeSettings: ({ studentLevel: nextLevel, outputLanguage: nextLang }) => {
          requestExplanation({
            ...currentExplainContext,
            studentLevel: nextLevel,
            outputLanguage: nextLang,
          });
        },
      });
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } catch (err) {
    showStudioError(err instanceof Error ? err.message : L.studio.errorGeneric);
  } finally {
    setLoading(false, false);
  }
}

function handleExplainClick() {
  if (isBusy) return;
  const typedText = document.getElementById('topic-input')?.value.trim() || '';
  const textFileContent = selectedFile && !selectedFile.isBinary ? selectedFile.textContent?.trim() || '' : '';
  const combinedText = [typedText, textFileContent].filter(Boolean).join('\n\n');
  if (!combinedText) {
    showStudioError(L.studio.errorEmpty);
    return;
  }
  const studentLevel = document.getElementById('level-select')?.value || 'beginner';
  const outputLanguage =
    document.getElementById('lang-select')?.value || (langCode === 'ta' ? 'Tamil' : 'English');
  requestExplanation({ topicText: combinedText, studentLevel, outputLanguage });
}

// ---------------- Visual Diagram Flow ----------------
async function handleVisualClick() {
  if (isBusy) return;
  showStudioError('');
  const typedText = document.getElementById('topic-input')?.value.trim() || '';
  const textFileContent = selectedFile && !selectedFile.isBinary ? selectedFile.textContent?.trim() || '' : '';
  const combinedText = [typedText, textFileContent].filter(Boolean).join('\n\n');
  if (!combinedText) {
    showStudioError(L.studio.errorEmpty);
    return;
  }

  const studentLevel = document.getElementById('level-select')?.value || 'beginner';
  const outputLanguage =
    document.getElementById('lang-select')?.value || (langCode === 'ta' ? 'Tamil' : 'English');
  const useAi = activeMode === 'ai' && aiAvailable;
  setLoading(true, false);

  try {
    const resp = await fetch('/api/visual/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topicText: combinedText,
        explanation: currentExplanation || undefined,
        studentLevel,
        outputLanguage,
        allowOfflineFallback: !useAi,
      }),
    });
    let data = null;
    try {
      data = await resp.json();
    } catch {
      // Ignore non-JSON
    }
    if (!resp.ok) {
      throw new Error((data && data.error) || `Request failed (${resp.status})`);
    }
    currentVisual = data;
    const section = document.getElementById('visual-section');
    const root = document.getElementById('visual-root');
    if (section && root) {
      section.hidden = false;
      renderVisualWorkspace(root, data, L.visual, langCode);
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } catch (err) {
    showStudioError(err instanceof Error ? err.message : L.studio.errorGeneric);
  } finally {
    setLoading(false, false);
  }
}

// ---------------- Step-by-Step & Animation Flow ----------------
async function handleSequenceClick() {
  if (isBusy) return;
  showStudioError('');
  const typedText = document.getElementById('topic-input')?.value.trim() || '';
  const textFileContent = selectedFile && !selectedFile.isBinary ? selectedFile.textContent?.trim() || '' : '';
  const combinedText = [typedText, textFileContent].filter(Boolean).join('\n\n');
  if (!combinedText) {
    showStudioError(L.studio.errorEmpty);
    return;
  }

  const studentLevel = document.getElementById('level-select')?.value || 'beginner';
  const outputLanguage =
    document.getElementById('lang-select')?.value || (langCode === 'ta' ? 'Tamil' : 'English');
  const useAi = activeMode === 'ai' && aiAvailable;
  const attachedVisual = currentVisual?.visuals?.[0] || undefined;
  setLoading(true, false);

  try {
    const resp = await fetch('/api/learning/sequence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topicText: combinedText,
        explanation: currentExplanation || undefined,
        visual: attachedVisual,
        studentLevel,
        outputLanguage,
        allowOfflineFallback: !useAi,
      }),
    });
    let data = null;
    try {
      data = await resp.json();
    } catch {
      // Ignore non-JSON
    }
    if (!resp.ok) {
      throw new Error((data && data.error) || `Request failed (${resp.status})`);
    }
    currentSequence = data;
    const section = document.getElementById('sequence-section');
    const root = document.getElementById('sequence-root');
    if (section && root) {
      section.hidden = false;
      renderSequencePlayer(root, data, L.sequence, langCode);
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } catch (err) {
    showStudioError(err instanceof Error ? err.message : L.studio.errorGeneric);
  } finally {
    setLoading(false, false);
  }
}

// ---------------- Universal Interactive Simulation Engine Flow ----------------
async function handleSimEngineClick() {
  if (isBusy) return;
  showStudioError('');
  const typedText = document.getElementById('topic-input')?.value.trim() || '';
  const textFileContent = selectedFile && !selectedFile.isBinary ? selectedFile.textContent?.trim() || '' : '';
  const combinedText = [typedText, textFileContent].filter(Boolean).join('\n\n');
  if (!combinedText) {
    showStudioError(L.studio.errorEmpty);
    return;
  }

  const studentLevel = document.getElementById('level-select')?.value || 'beginner';
  const outputLanguage =
    document.getElementById('lang-select')?.value || (langCode === 'ta' ? 'Tamil' : 'English');
  const useAi = activeMode === 'ai' && aiAvailable;
  setLoading(true, false);

  try {
    const resp = await fetch('/api/simulation/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topicText: combinedText,
        explanation: currentExplanation || undefined,
        studentLevel,
        outputLanguage,
        allowOfflineFallback: !useAi,
      }),
    });
    let data = null;
    try {
      data = await resp.json();
    } catch {
      // Ignore non-JSON
    }
    if (!resp.ok) {
      throw new Error((data && data.error) || `Request failed (${resp.status})`);
    }
    currentSimWorkspace = data;
    const section = document.getElementById('simulation-section');
    const root = document.getElementById('simulation-root');
    if (section && root) {
      section.hidden = false;
      renderSimulationWorkspace(root, data, L.simWorkspace, langCode);
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } catch (err) {
    showStudioError(err instanceof Error ? err.message : L.studio.errorGeneric);
  } finally {
    setLoading(false, false);
  }
}

// ---------------- Universal Interactive Activity Engine Flow ----------------
async function handleActivityClick() {
  if (isBusy) return;
  showStudioError('');
  const typedText = document.getElementById('topic-input')?.value.trim() || '';
  const textFileContent = selectedFile && !selectedFile.isBinary ? selectedFile.textContent?.trim() || '' : '';
  const combinedText = [typedText, textFileContent].filter(Boolean).join('\n\n');
  if (!combinedText) {
    showStudioError(L.studio.errorEmpty);
    return;
  }

  const studentLevel = document.getElementById('level-select')?.value || 'beginner';
  const outputLanguage =
    document.getElementById('lang-select')?.value || (langCode === 'ta' ? 'Tamil' : 'English');
  const useAi = activeMode === 'ai' && aiAvailable;
  setLoading(true, false);

  try {
    const resp = await fetch('/api/activity/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topicText: combinedText,
        explanation: currentExplanation || undefined,
        visual: currentVisual?.visuals?.[0] || undefined,
        sequence: currentSequence || undefined,
        simulation: currentSimWorkspace?.simulation || undefined,
        studentLevel,
        outputLanguage,
        allowOfflineFallback: !useAi,
      }),
    });
    let data = null;
    try {
      data = await resp.json();
    } catch {
      // Ignore non-JSON
    }
    if (!resp.ok) {
      throw new Error((data && data.error) || `Request failed (${resp.status})`);
    }
    currentActivitySet = data;
    const section = document.getElementById('activity-section');
    const root = document.getElementById('activity-root');
    if (section && root) {
      section.hidden = false;
      renderActivityWorkspace(root, data, L.activityWorkspace, langCode);
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } catch (err) {
    showStudioError(err instanceof Error ? err.message : L.studio.errorGeneric);
  } finally {
    setLoading(false, false);
  }
}

// ---------------- AI Video Explanation Engine Flow ----------------
async function handleVideoClick() {
  if (isBusy) return;
  showStudioError('');
  const typedText = document.getElementById('topic-input')?.value.trim() || '';
  const textFileContent = selectedFile && !selectedFile.isBinary ? selectedFile.textContent?.trim() || '' : '';
  const combinedText = [typedText, textFileContent].filter(Boolean).join('\n\n');
  if (!combinedText) {
    showStudioError(L.studio.errorEmpty);
    return;
  }

  const studentLevel = document.getElementById('level-select')?.value || 'beginner';
  const outputLanguage =
    document.getElementById('lang-select')?.value || (langCode === 'ta' ? 'Tamil' : 'English');
  const useAi = activeMode === 'ai' && aiAvailable;
  setLoading(true, false);

  try {
    const resp = await fetch('/api/video/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topicText: combinedText,
        explanation: currentExplanation || undefined,
        visual: currentVisual?.visuals?.[0] || undefined,
        sequence: currentSequence || undefined,
        simulation: currentSimWorkspace?.simulation || undefined,
        studentLevel,
        outputLanguage,
        durationPreference: 'standard',
        allowOfflineFallback: !useAi,
      }),
    });
    let data = null;
    try {
      data = await resp.json();
    } catch {
      // Ignore non-JSON
    }
    if (!resp.ok) {
      throw new Error((data && data.error) || `Request failed (${resp.status})`);
    }
    currentVideoPlan = data;
    const section = document.getElementById('video-section');
    const root = document.getElementById('video-root');
    if (section && root) {
      section.hidden = false;
      renderVideoPlayer(root, data, L.videoPlayer, langCode);
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } catch (err) {
    showStudioError(err instanceof Error ? err.message : L.studio.errorGeneric);
  } finally {
    setLoading(false, false);
  }
}

// ---------------- AI Assessment & Personalised Learning Flow ----------------
async function handleAssessmentClick() {
  if (isBusy) return;
  showStudioError('');
  const typedText = document.getElementById('topic-input')?.value.trim() || '';
  const textFileContent = selectedFile && !selectedFile.isBinary ? selectedFile.textContent?.trim() || '' : '';
  const combinedText = [typedText, textFileContent].filter(Boolean).join('\n\n');
  if (!combinedText) {
    showStudioError(L.studio.errorEmpty);
    return;
  }

  const studentLevel = document.getElementById('level-select')?.value || 'beginner';
  const outputLanguage =
    document.getElementById('lang-select')?.value || (langCode === 'ta' ? 'Tamil' : 'English');
  const useAi = activeMode === 'ai' && aiAvailable;
  setLoading(true, false);

  try {
    const resp = await fetch('/api/assessment/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-student-id': getStudentId(),
      },
      body: JSON.stringify({
        studentId: getStudentId(),
        topicText: combinedText,
        explanation: currentExplanation || undefined,
        mode: 'practice',
        studentLevel,
        outputLanguage,
        questionCount: 5,
        allowOfflineFallback: !useAi,
      }),
    });
    let data = null;
    try { data = await resp.json(); } catch { /* ignore */ }
    if (!resp.ok) throw new Error((data && data.error) || `Request failed (${resp.status})`);

    currentAssessment = data;
    currentAssessmentState = null;
    const section = document.getElementById('assessment-section');
    const root = document.getElementById('assessment-root');
    if (section && root) {
      section.hidden = false;
      currentAssessmentState = renderAssessmentWorkspace(root, data, L.assessmentWorkspace, langCode, {
        onOpenEngine: (rec) => {
          const map = {
            explanation: () => handleExplainClick(),
            video: () => handleVideoClick(),
            sequence: () => handleSequenceClick(),
            simulation: () => handleSimEngineClick(),
            activity: () => handleActivityClick(),
            assessment: () => handleAssessmentClick(),
          };
          map[rec.target_engine]?.();
        },
      });
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } catch (err) {
    showStudioError(err instanceof Error ? err.message : L.studio.errorGeneric);
  } finally {
    setLoading(false, false);
  }
}

// ---------------- Unified Student Learning Dashboard & Workspace Flow ----------------
function refreshStudentDashboard() {
  const root = document.getElementById('student-dashboard-root');
  if (!root) return;
  renderStudentDashboard(
    root,
    { ...L.dashboard, progressStrings: L.assessmentWorkspace },
    {
      onStartNew: () => {
        document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('topic-input')?.focus();
      },
      onResumeSession: (saved) => launchUnifiedSession(saved),
      onRecommendation: (rec) => {
        if (rec.topic && rec.topic !== 'Any topic') {
          const inp = document.getElementById('topic-input');
          if (inp) inp.value = rec.topic;
        }
        const map = {
          explanation: () => handleExplainClick(),
          video: () => handleVideoClick(),
          sequence: () => handleSequenceClick(),
          simulation: () => handleSimEngineClick(),
          activity: () => handleActivityClick(),
          assessment: () => handleAssessmentClick(),
        };
        map[rec.target_engine]?.();
      },
    },
  );
}

function launchUnifiedSession(sessionInput) {
  const wsSection = document.getElementById('unified-workspace-section');
  const wsRoot = document.getElementById('unified-workspace-root');
  const dashSection = document.getElementById('student-dashboard-section');
  if (!wsSection || !wsRoot) return;
  wsSection.hidden = false;
  if (dashSection) dashSection.hidden = true;
  currentUnifiedSession = openUnifiedWorkspace(wsRoot, sessionInput, L, langCode, {
    onBack: () => {
      wsSection.hidden = true;
      if (dashSection) dashSection.hidden = false;
      refreshStudentDashboard();
      dashSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  });
  wsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function handleUnifiedLessonClick() {
  if (isBusy) return;
  showStudioError('');
  const typedText = document.getElementById('topic-input')?.value.trim() || '';
  const textFileContent = selectedFile && !selectedFile.isBinary ? selectedFile.textContent?.trim() || '' : '';
  const combinedText = [typedText, textFileContent].filter(Boolean).join('\n\n');
  if (!combinedText && !selectedFile?.isBinary) {
    showStudioError(L.studio.errorEmpty);
    return;
  }

  const studentLevel = document.getElementById('level-select')?.value || 'beginner';
  const outputLanguage =
    document.getElementById('lang-select')?.value || (langCode === 'ta' ? 'Tamil' : 'English');
  const useAi = activeMode === 'ai' && aiAvailable;
  setLoading(true, false);

  try {
    // 1. Understand input via Concept Understanding Engine (supports text + PDF + image!)
    const conceptPayload = {
      inputText: combinedText || undefined,
      outputLanguage,
      gradeLevel: document.getElementById('grade-select')?.value || 'Class 9–10',
      allowOfflineFallback: !useAi,
    };
    if (selectedFile?.isBinary && useAi) {
      conceptPayload.file = {
        name: selectedFile.name,
        mimeType: selectedFile.mimeType,
        size: selectedFile.size,
        dataBase64: selectedFile.dataBase64,
      };
    }

    let concept = null;
    try {
      const cResp = await fetch('/api/concept/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(conceptPayload),
      });
      if (cResp.ok) concept = await cResp.json();
    } catch { /* degrade gracefully */ }

    const resolvedTopic = concept?.identification?.topic || combinedText || selectedFile?.name || 'Topic';

    // 2. Select best teaching methods & sequence dynamically
    let teachingPlan = null;
    try {
      const tResp = await fetch('/api/teaching/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicText: resolvedTopic,
          concept: concept || undefined,
          studentLevel,
          outputLanguage,
          allowOfflineFallback: !useAi,
        }),
      });
      if (tResp.ok) teachingPlan = await tResp.json();
    } catch { /* degrade gracefully */ }

    const sections = buildDynamicSections(teachingPlan);
    launchUnifiedSession({
      sessionId: `ws_${Date.now().toString(36)}`,
      topic: resolvedTopic,
      subject: concept?.identification?.subject || null,
      studentLevel,
      outputLanguage,
      useAi,
      concept,
      teachingPlan,
      sections,
      activeSection: sections[0],
      viewedSections: [],
      completedSections: [],
      cache: {},
    });
  } catch (err) {
    showStudioError(err instanceof Error ? err.message : L.studio.errorGeneric);
  } finally {
    setLoading(false, false);
  }
}

function handleRefine(event) {
  event.preventDefault();
  const refineInstruction = document.getElementById('refine-input')?.value.trim() || '';
  if (!refineInstruction) return;
  runRefinement(refineInstruction);
}

// ---------------- Fullscreen & Download ----------------
function toggleFullscreen(forceExit = false) {
  const wrap = document.getElementById('sim-frame-wrap');
  const exitBtn = document.getElementById('exit-fs-btn');
  const fsBtn = document.getElementById('fullscreen-btn');
  if (!wrap || !exitBtn || !fsBtn) return;

  const nextState = forceExit ? false : !wrap.classList.contains('is-fullscreen');
  wrap.classList.toggle('is-fullscreen', nextState);
  exitBtn.hidden = !nextState;
  fsBtn.textContent = nextState ? L.viewer.exitFullscreenBtn : L.viewer.fullscreenBtn;
}

function downloadSimulatorHtml() {
  if (!currentSim || !currentSim.simulatorHtml) return;
  const blob = new Blob([currentSim.simulatorHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFileSlug(currentSim.title)}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------- Populate Copy & Language Switching ----------------
function populateCopy(syncOutputLang = false) {
  const S = L.studio;
  const V = L.viewer;
  const SV = L.saved;

  document.title = L.meta.pageTitle;
  setText('brand-name', L.meta.appName);
  setText('nav-studio', L.nav.studio);
  setText('nav-explore', L.nav.explore);
  setText('nav-saved', L.nav.saved);
  setText('nav-quiz', L.nav.quiz);
  setText('nav-new-btn', L.nav.newTopic);
  setText('toolbar-label', S.toolbarLabel);
  setText('lang-toggle', L.nav.switchLangLabel);

  setText('hero-eyebrow', S.eyebrow);
  setText('hero-title', S.heroTitle);
  setText('hero-lead', S.heroLead);
  setText('hero-caption', S.heroCaption);
  const heroImg = document.getElementById('hero-img');
  if (heroImg) heroImg.setAttribute('alt', S.heroImgAlt);

  setText('dropzone-title', S.dropTitle);
  setText('file-change-btn', S.dropChange);
  setText('file-remove-btn', S.removeFile);
  setText('topic-label', S.orLabel);
  setText('grade-label', S.gradeLabel);
  setText('level-label', S.levelLabel);
  setText('lang-label', S.outputLangLabel);

  // Visual subject showcase cards (pure illustration showcase, not clickable sample topics)
  const E = L.explore;
  if (E) {
    setText('explore-title', E.title);
    setText('explore-subtitle', E.subtitle);
    E.cards.forEach((card, i) => {
      setText(`explore-badge-${i}`, card.badge);
      setText(`explore-card-title-${i}`, card.title);
      setText(`explore-card-desc-${i}`, card.desc);
      const img = document.getElementById(`explore-img-${i}`);
      if (img) img.setAttribute('alt', card.imgAlt);
    });
  }
  if (!isBusy) {
    setText('build-btn-text', S.buildButton);
    setText('unified-lesson-label', S.unifiedButton);
    setText('more-tools-label', S.moreToolsLabel || 'More Learning Tools (8)');
    setText('explain-btn-text', S.explainButton);
    setText('visual-btn-text', S.visualButton);
    setText('sequence-btn-text', S.sequenceButton);
    setText('sim-engine-btn-text', S.simEngineButton);
    setText('activity-btn-text', S.activityButton);
    setText('video-btn-text', S.videoButton);
    setText('assessment-btn-text', S.assessmentButton);
    setText('refine-btn', V.refineBtn);
  }

  setText('download-btn', V.downloadBtn);
  const isFs = document.getElementById('sim-frame-wrap')?.classList.contains('is-fullscreen');
  setText('fullscreen-btn', isFs ? V.exitFullscreenBtn : V.fullscreenBtn);
  setText('exit-fs-btn', V.exitFullscreenBtn);
  setText('formulas-label', V.formulasTitle);
  setText('simplifications-title', V.simplificationsTitle);
  setText('refine-label', V.refineTitle);
  setText('sandbox-note', V.sandboxNote);
  setText('sim-error-heading', V.simRuntimeError);
  setText('sim-repair-btn', V.simRepairBtn);

  setText('saved-title', SV.title);
  setText('saved-subtitle', SV.subtitle);
  setText('saved-empty', SV.empty);
  setText('clear-saved-btn', SV.clearAllBtn);

  setText('footer-text', L.footer.text);
  setText('footer-privacy', L.footer.privacy);

  const topicInput = document.getElementById('topic-input');
  if (topicInput) topicInput.placeholder = S.topicPlaceholder;

  const refineInput = document.getElementById('refine-input');
  if (refineInput) refineInput.placeholder = V.refinePlaceholder;

  // Hero feature badges
  const metaWrap = document.getElementById('hero-meta');
  if (metaWrap) {
    metaWrap.innerHTML = '';
    const paletteClasses = ['pill-blue', 'pill-teal', 'pill-amber', 'pill-violet'];
    S.heroMeta.forEach((text, i) => {
      const span = document.createElement('span');
      span.className = `feature-pill ${paletteClasses[i % paletteClasses.length]}`;
      span.textContent = text;
      metaWrap.appendChild(span);
    });
  }

  // Grade selector (preserve current choice)
  const gradeSelect = document.getElementById('grade-select');
  if (gradeSelect) {
    const prev = gradeSelect.value || 'Class 9–10';
    gradeSelect.innerHTML = '';
    S.grades.forEach((g) => {
      const opt = document.createElement('option');
      opt.value = g;
      opt.textContent = g;
      if (g === prev) opt.selected = true;
      gradeSelect.appendChild(opt);
    });
  }

  // Student reading depth selector (Beginner / Intermediate / Advanced)
  const levelSelect = document.getElementById('level-select');
  if (levelSelect) {
    const prev = levelSelect.value || 'beginner';
    levelSelect.innerHTML = '';
    const labels = {
      beginner: L.explanation.levelBeginner,
      intermediate: L.explanation.levelIntermediate,
      advanced: L.explanation.levelAdvanced,
    };
    S.levels.forEach((lvl) => {
      const opt = document.createElement('option');
      opt.value = lvl;
      opt.textContent = labels[lvl] || lvl;
      if (lvl === prev) opt.selected = true;
      levelSelect.appendChild(opt);
    });
  }

  // Output language selector (English / Tamil)
  const langSelect = document.getElementById('lang-select');
  if (langSelect) {
    const targetVal = syncOutputLang
      ? langCode === 'ta'
        ? 'Tamil'
        : 'English'
      : langSelect.value || (langCode === 'ta' ? 'Tamil' : 'English');
    langSelect.innerHTML = '';
    S.outputLangs.forEach((l) => {
      const opt = document.createElement('option');
      opt.value = l;
      opt.textContent = l === 'Tamil' ? 'தமிழ் (Tamil)' : 'English';
      if (l === targetVal) opt.selected = true;
      langSelect.appendChild(opt);
    });
  }

  if (currentSim) {
    const sourceBadge = document.getElementById('viewer-source-badge');
    if (sourceBadge) {
      const isAi = currentSim.origin === 'ai';
      sourceBadge.textContent = isAi ? V.badgeAi : V.badgeLocal;
    }
  }

  updateModeUI();
  renderSavedList();

  // Keep dashboard & unified workspace localized cleanly
  refreshStudentDashboard();
  if (currentUnifiedSession && !document.getElementById('unified-workspace-section')?.hidden) {
    launchUnifiedSession({
      ...currentUnifiedSession,
      viewedSections: [...(currentUnifiedSession.viewedSections || [])],
      completedSections: [...(currentUnifiedSession.completedSections || [])],
    });
  }

  // Re-render active assessment WITHOUT losing student progress/answers
  if (currentAssessment) {
    const aRoot = document.getElementById('assessment-root');
    if (aRoot) {
      currentAssessmentState = renderAssessmentWorkspace(
        aRoot,
        currentAssessment,
        L.assessmentWorkspace,
        langCode,
        { state: currentAssessmentState },
      );
    }
  }

  // Re-render active video player labels in chosen UI language without re-calling AI
  if (currentVideoPlan) {
    const vidRoot = document.getElementById('video-root');
    if (vidRoot) renderVideoPlayer(vidRoot, currentVideoPlan, L.videoPlayer, langCode);
  }

  // Re-render active activity workspace labels in chosen UI language without re-calling AI
  if (currentActivitySet) {
    const actRoot = document.getElementById('activity-root');
    if (actRoot) renderActivityWorkspace(actRoot, currentActivitySet, L.activityWorkspace, langCode);
  }

  // Re-render active simulation workspace labels in chosen UI language without re-calling AI
  if (currentSimWorkspace) {
    const simRoot = document.getElementById('simulation-root');
    if (simRoot) renderSimulationWorkspace(simRoot, currentSimWorkspace, L.simWorkspace, langCode);
  }

  // Re-render active sequence labels in chosen UI language without rebuilding from AI
  if (currentSequence) {
    const seqRoot = document.getElementById('sequence-root');
    if (seqRoot) renderSequencePlayer(seqRoot, currentSequence, L.sequence, langCode);
  }

  // Re-render active visual labels in chosen UI language WITHOUT rebuilding from AI
  if (currentVisual) {
    const visRoot = document.getElementById('visual-root');
    if (visRoot) renderVisualWorkspace(visRoot, currentVisual, L.visual, langCode);
  }

  // Re-render active explanation labels in chosen UI language without making an extra API call
  if (currentExplanation) {
    const expRoot = document.getElementById('explanation-root');
    if (expRoot) {
      renderExplanation(expRoot, currentExplanation, L.explanation, {
        onChangeSettings: ({ studentLevel: nextLevel, outputLanguage: nextLang }) => {
          requestExplanation({
            ...currentExplainContext,
            studentLevel: nextLevel,
            outputLanguage: nextLang,
          });
        },
      });
    }
  }

  // Re-render active quiz labels in chosen UI language WITHOUT wiping answers/score
  if (currentSim && Array.isArray(currentSim.questions) && currentSim.questions.length > 0) {
    const quizRoot = document.getElementById('quiz-root');
    if (quizRoot) {
      renderQuiz(quizRoot, currentSim.questions, L.quiz, currentQuizAnswers, (updatedAnswers) => {
        currentQuizAnswers = updatedAnswers;
      });
    }
  }
}

function toggleUiLanguage() {
  langCode = setCurrentLangCode(langCode === 'en' ? 'ta' : 'en');
  L = getLang(langCode);
  populateCopy(false);
  // Preserve current simulator (never overwrite AI-generated or refined sims)
  if (currentSim) {
    showRefineNotice(L.viewer.langSwitchKeepNotice);
  }
}

function bindEvents() {
  const fileInput = document.getElementById('file-input');
  const dropzone = document.getElementById('dropzone');
  const fileChangeBtn = document.getElementById('file-change-btn');
  const fileRemoveBtn = document.getElementById('file-remove-btn');
  const studioForm = document.getElementById('studio-form');
  const refineForm = document.getElementById('refine-form');
  const topicInput = document.getElementById('topic-input');

  const openPicker = () => fileInput?.click();

  dropzone?.addEventListener('click', openPicker);
  dropzone?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  });
  fileChangeBtn?.addEventListener('click', openPicker);
  fileRemoveBtn?.addEventListener('click', () => {
    selectedFile = null;
    if (fileInput) fileInput.value = '';
    updateFileUI();
  });

  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handlePickedFile(file);
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dropzone?.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    dropzone?.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
    });
  });
  dropzone?.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) handlePickedFile(file);
  });

  topicInput?.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      studioForm?.requestSubmit();
    }
  });

  studioForm?.addEventListener('submit', handleBuild);
  document.getElementById('unified-lesson-btn')?.addEventListener('click', handleUnifiedLessonClick);
  document.getElementById('explain-btn')?.addEventListener('click', handleExplainClick);
  document.getElementById('visual-btn')?.addEventListener('click', handleVisualClick);
  document.getElementById('sequence-btn')?.addEventListener('click', handleSequenceClick);
  document.getElementById('sim-engine-btn')?.addEventListener('click', handleSimEngineClick);
  document.getElementById('activity-btn')?.addEventListener('click', handleActivityClick);
  document.getElementById('video-btn')?.addEventListener('click', handleVideoClick);
  document.getElementById('assessment-btn')?.addEventListener('click', handleAssessmentClick);
  refineForm?.addEventListener('submit', handleRefine);

  document.getElementById('mode-toggle')?.addEventListener('click', handleModeToggle);
  document.getElementById('lang-toggle')?.addEventListener('click', toggleUiLanguage);
  document.getElementById('download-btn')?.addEventListener('click', downloadSimulatorHtml);
  document.getElementById('fullscreen-btn')?.addEventListener('click', () => toggleFullscreen(false));
  document.getElementById('exit-fs-btn')?.addEventListener('click', () => toggleFullscreen(true));
  document.getElementById('sim-repair-btn')?.addEventListener('click', () => {
    if (lastSimError) {
      runRefinement(`Fix this JavaScript runtime error inside the simulator: ${lastSimError}`);
    }
  });

  document.getElementById('nav-new-btn')?.addEventListener('click', () => {
    toggleFullscreen(true);
    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.getElementById('topic-input')?.focus();
  });

  document.getElementById('clear-saved-btn')?.addEventListener('click', () => {
    persistSaved([]);
    renderSavedList();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggleFullscreen(true);
  });

  // Listen strictly to runtime errors emitted by our own sandboxed simulator iframe
  window.addEventListener('message', (event) => {
    const iframe = document.getElementById('sim-iframe');
    if (!iframe || event.source !== iframe.contentWindow) return;
    const data = event.data;
    if (data && data.type === 'labtouch:sim-error' && data.message) {
      showSimRuntimeError(data.message);
    }
  });
}

function init() {
  populateCopy(true);
  bindEvents();
  refreshStudentDashboard();
  detectBackendCapabilities();
  initPlayfulInteractions();
}

init();
