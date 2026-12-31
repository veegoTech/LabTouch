import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GEMINI_TIMEOUT_MS,
  IS_PROD,
  MAX_FILE_BYTES,
  MAX_REFINE_CHARS,
  MAX_TEXT_CHARS,
  PORT,
  rateLimit,
  sendApiError,
  stripMarkdownFences,
  validateAndProcessUploadedFile,
  type MultimodalInputBlock,
  type UploadedFilePayload,
} from './server/shared.js';
import { callStructuredAi, getActiveProviderInfo } from './server/providers.js';
import { getLessonCacheStats } from './server/lesson-cache.js';
import { analyzeConcept } from './server/concept/engine.js';
import { selectTeachingMethods } from './server/teaching/engine.js';
import { generateExplanation } from './server/explanation/engine.js';
import { generateVisual } from './server/visual/engine.js';
import { generateLearningSequence } from './server/sequence/engine.js';
import { generateSimulation } from './server/simulation/engine.js';
import { validateSimulationResult } from './server/simulation/validator.js';
import { generateActivities } from './server/activity/engine.js';
import { evaluateActivitySubmission, getActivityProgress } from './server/activity/evaluator.js';
import { getVideoStatus, planVideoLesson, renderVideoLesson } from './server/video/engine.js';
import {
  evaluateSingleAnswer,
  generateAssessment,
  getStudentHistory,
  getStudentProfile,
  getStudentProgress,
  getStudentRecommendations,
  submitFullAssessment,
} from './server/assessment/engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CSP_META =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:;">`;

const ERROR_BRIDGE_SCRIPT =
  `<script>window.addEventListener('error',function(e){try{parent.postMessage({type:'labtouch:sim-error',message:String(e.message||'Runtime error')},'*');}catch(_){}});window.addEventListener('unhandledrejection',function(e){try{parent.postMessage({type:'labtouch:sim-error',message:String((e.reason&&e.reason.message)||e.reason||'Unhandled error')},'*');}catch(_){}});</script>`;

interface SimulatorResult {
  title: string;
  subject: string;
  gradeLevel: string;
  summary: string;
  formulas: string[];
  simplifications: string[];
  simulatorHtml: string;
  questions: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

function injectSimulatorCsp(html: string): string {
  const trimmed = html.trim();
  if (/<!doctype html/i.test(trimmed) || /<html[\s>]/i.test(trimmed)) {
    if (/<head[\s>]/i.test(trimmed)) {
      return trimmed.replace(/<head([^>]*)>/i, `<head$1>\n${CSP_META}\n${ERROR_BRIDGE_SCRIPT}`);
    }
    return trimmed.replace(/<html([^>]*)>/i, `<html$1><head>${CSP_META}${ERROR_BRIDGE_SCRIPT}</head>`);
  }
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${CSP_META}
${ERROR_BRIDGE_SCRIPT}
<title>LabTouch Simulator</title>
</head>
<body>
${trimmed}
</body>
</html>`;
}

function validateAndNormalizeResult(parsed: unknown, fallbackGrade: string): SimulatorResult {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('The simulator generator returned an invalid structure.');
  }
  const obj = parsed as Record<string, unknown>;
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 120) : 'Interactive Simulator';
  const subject = typeof obj.subject === 'string' && obj.subject.trim() ? obj.subject.trim().slice(0, 60) : 'General Science';
  const summary = typeof obj.summary === 'string' && obj.summary.trim() ? obj.summary.trim().slice(0, 600) : '';
  const formulas = Array.isArray(obj.formulas)
    ? obj.formulas.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).map((f) => f.trim()).slice(0, 6)
    : [];
  const simplifications = Array.isArray(obj.simplifications)
    ? obj.simplifications
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
        .slice(0, 6)
    : [];
  const rawHtml = typeof obj.simulatorHtml === 'string' ? obj.simulatorHtml.trim() : '';
  if (!rawHtml || rawHtml.length < 100) {
    throw new Error('The generated simulator HTML was empty or incomplete. Please try again.');
  }

  const questionsRaw = Array.isArray(obj.questions) ? obj.questions : [];
  const questions = questionsRaw
    .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
    .map((q) => {
      const options = Array.isArray(q.options)
        ? q.options.filter((o): o is string => typeof o === 'string').slice(0, 4)
        : [];
      const correctIdx =
        typeof q.correctIndex === 'number' && Number.isInteger(q.correctIndex)
          ? Math.max(0, Math.min(options.length - 1, q.correctIndex))
          : 0;
      return {
        question: typeof q.question === 'string' ? q.question.trim() : '',
        options,
        correctIndex: correctIdx,
        explanation: typeof q.explanation === 'string' ? q.explanation.trim() : '',
      };
    })
    .filter((q) => q.question.length > 0 && q.options.length === 4)
    .slice(0, 5);

  return {
    title,
    subject,
    gradeLevel: fallbackGrade,
    summary,
    formulas,
    simplifications,
    simulatorHtml: injectSimulatorCsp(rawHtml),
    questions,
  };
}

const SYSTEM_INSTRUCTION = `You are LabTouch Studio, an expert interactive educational simulator designer for school students and classroom projectors.
Given ANY uploaded document, photo, notes, or text topic from ANY school subject (Physics, Chemistry, Biology, Mathematics, Economics, Geography, Computer Science, History, etc.), convert the core concept into a working, scientifically accurate, single-file interactive simulator.

Return ONLY valid JSON matching the requested schema.

RULES FOR simulatorHtml (CRITICAL):
1. Must be a complete, self-contained HTML5 document using ONLY plain HTML, CSS, vanilla JavaScript, and inline SVG (or HTML5 Canvas if particles/fluid/physics trajectories work better).
2. ZERO external resources: no CDN links, no Google Fonts, no external images, no fetch(), no XMLHttpRequest, no localStorage, no window.alert/confirm/prompt.
3. Visual style: clean, bright, high-contrast classroom design:
   - Background: #f6f8fa, cards: #ffffff with 1px solid #d5dde5 border, rounded 10px–12px
   - Text: #111827 primary, #435060 secondary, system sans-serif font (ui-sans-serif, system-ui, sans-serif) and monospace tabular-nums for all live numbers
   - Accent color: #1d4ed8 (Physics/Maths/General) or #0f766e (Chemistry/Biology) or #b45309 (Economics/Humanities)
   - Never use dark neon themes, purple gradients, or cramped layouts.
4. Mobile-first & Projector-ready layout:
   - On wide screens (>= 760px), place the large interactive SVG/Canvas stage on the left (~60% width) and controls on the right (~40% width).
   - On mobile phones (< 760px), stack cleanly: diagram first, controls right below, live readings strip below.
   - Make every button and slider touch target >= 44px tall. Include clear labels, exact units, and live numeric readouts next to every slider.
   - Include a working Reset button (and Play/Pause or state toggle button if the concept involves motion or steps).
   - Keep the page compact vertically (aim to fit cleanly within ~600–720px height on desktop so students see the diagram, controls, and live readings together).
5. Educational accuracy & honesty:
   - Use mathematically exact formulas and realistic numbers for the topic (e.g., 6 V across 3 Ω = 2.00 A; 100 N on 4 rope segments = 25 N; 1 m pendulum at g = 9.8 m/s² -> T = 2.01 s; 25 mL 0.1 M HCl + 25 mL 0.1 M NaOH -> pH 7.00).
   - Visually update the diagram smoothly in real time whenever ANY slider or button changes.
   - Label diagram parts clearly inside the SVG with readable font sizes (>= 13px in viewBox) and zero overlapping text.
   - Never use color alone to convey status (always pair colors with explicit text labels or symbols).
   - Respect prefers-reduced-motion.
   - Always make sure the JavaScript runs immediately on load with zero errors, initializing default values so the student sees a rich working simulation right away.
6. Keep all explanations, labels, and quiz questions in simple, clear language suited to the requested grade level. If the user asks to write in Tamil (or uploads Tamil content), write ALL visible UI text, labels, explanations, and quiz questions in natural, clear Tamil script (தமிழ்) while keeping standard scientific symbols/units (V, Ω, A, N, m/s², pH, °C).
7. Generate EXACTLY 5 multiple-choice questions that test understanding of the actual simulator math and cause-and-effect, each with 4 options, 1 correctIndex (0-3), and a short clear explanation.`;

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Short clear title of the topic simulator.' },
    subject: { type: 'string', description: 'Detected school subject (e.g., Physics, Chemistry, Biology, Mathematics, Economics).' },
    summary: { type: 'string', description: '1-2 sentence plain-language introduction for students.' },
    formulas: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 4 key formulas or rules used in the simulation.',
    },
    simplifications: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 5 honest simplifications or assumptions made in this interactive model.',
    },
    simulatorHtml: {
      type: 'string',
      description: 'Complete self-contained HTML5 document (plain HTML/CSS/JS/SVG) for the interactive simulator.',
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          correctIndex: { type: 'integer' },
          explanation: { type: 'string' },
        },
        required: ['question', 'options', 'correctIndex', 'explanation'],
      },
      description: 'Exactly 5 multiple-choice questions with 4 options each.',
    },
  },
  required: ['title', 'subject', 'summary', 'formulas', 'simplifications', 'simulatorHtml', 'questions'],
};

const app = express();
app.use(express.json({ limit: '15mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  const active = getActiveProviderInfo();
  res.json({
    status: 'ok',
    aiEnabled: active.configured,
    provider: active.provider,
    model: active.model,
    supportsPdf: active.supportsPdf,
    supportsImages: active.supportsImages,
    endpoints: [
      '/api/health',
      '/api/concept/analyze',
      '/api/teaching/select',
      '/api/explanation/generate',
      '/api/visual/generate',
      '/api/learning/sequence',
      '/api/simulation/generate',
      '/api/simulation/validate',
      '/api/activity/generate',
      '/api/activity/evaluate',
      '/api/activity/progress',
      '/api/video/plan',
      '/api/video/render',
      '/api/video/status/:id',
      '/api/assessment/generate',
      '/api/assessment/evaluate',
      '/api/assessment/submit',
      '/api/assessment/history',
      '/api/learning/profile',
      '/api/learning/progress',
      '/api/learning/recommendations',
      '/api/lesson-cache/stats',
      '/api/generate-simulator',
    ],
    supportedMimeTypes: active.supportedMimeTypes,
    maxFileBytes: MAX_FILE_BYTES,
    maxTextChars: MAX_TEXT_CHARS,
  });
});

// Universal AI Concept Understanding Engine endpoint
app.post('/api/concept/analyze', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await analyzeConcept(req.body || {});
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'concept/analyze', err, 'Failed to analyze concept.');
  }
});

// Intelligent Teaching Method Selector endpoint
app.post('/api/teaching/select', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await selectTeachingMethods(req.body || {});
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'teaching/select', err, 'Failed to select teaching methods.');
  }
});

// Universal Explanation Engine endpoint
app.post('/api/explanation/generate', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await generateExplanation(req.body || {});
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'explanation/generate', err, 'Failed to generate explanation.');
  }
});

// Universal Diagram & Educational Visual Engine endpoint
app.post('/api/visual/generate', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await generateVisual(req.body || {});
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'visual/generate', err, 'Failed to generate visual.');
  }
});

// Universal Step-by-Step & Animation Engine endpoint
app.post('/api/learning/sequence', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await generateLearningSequence(req.body || {});
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'learning/sequence', err, 'Failed to generate learning sequence.');
  }
});

// Universal Interactive Simulation Engine endpoints
app.post('/api/simulation/generate', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await generateSimulation(req.body || {});
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'simulation/generate', err, 'Failed to generate simulation.');
  }
});

app.post('/api/simulation/validate', rateLimit, (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as {
      spec?: unknown;
      simulation?: unknown;
      topic?: unknown;
      subject?: unknown;
      language?: unknown;
      studentLevel?: unknown;
    };
    const payload =
      body.spec && typeof body.spec === 'object'
        ? body.spec
        : body.simulation && typeof body.simulation === 'object'
          ? { simulation_necessary: true, topic: body.topic || 'Simulation', simulation: body.simulation }
          : body;

    const lvl =
      body.studentLevel === 'intermediate' || body.studentLevel === 'advanced'
        ? body.studentLevel
        : 'beginner';
    const outcome = validateSimulationResult(payload, {
      topicFallback: typeof body.topic === 'string' && body.topic.trim() ? body.topic.trim().slice(0, 120) : 'Simulation',
      subjectFallback: typeof body.subject === 'string' && body.subject.trim() ? body.subject.trim().slice(0, 80) : null,
      language: typeof body.language === 'string' && body.language.trim() ? body.language.trim().slice(0, 40) : 'English',
      studentLevel: lvl,
    });

    if (!outcome.ok || !outcome.result) {
      res.status(400).json({
        valid: false,
        errors: outcome.issues,
        warnings: [],
        checked_rules: [
          'safe_identifier_check',
          'variable_bounds_check',
          'formula_security_and_compile',
          'curve_formula_compile',
          'experiment_preset_validation',
        ],
        normalized: null,
      });
      return;
    }

    res.json({
      valid: true,
      errors: outcome.result.validation.errors,
      warnings: outcome.result.validation.warnings,
      checked_rules: outcome.result.validation.checked_rules,
      normalized: outcome.result,
    });
  } catch (err: unknown) {
    sendApiError(res, 'simulation/validate', err, 'Failed to validate simulation specification.');
  }
});

// Universal Interactive Learning Activity Engine endpoints
app.post('/api/activity/generate', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await generateActivities(req.body || {});
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'activity/generate', err, 'Failed to generate activities.');
  }
});

app.post('/api/activity/evaluate', rateLimit, (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as { activity?: unknown; response?: unknown };
    if (!body.activity || typeof body.activity !== 'object' || Array.isArray(body.activity)) {
      res.status(400).json({ error: 'Please provide a valid "activity" object to evaluate.' });
      return;
    }
    const result = evaluateActivitySubmission(body as Parameters<typeof evaluateActivitySubmission>[0]);
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'activity/evaluate', err, 'Failed to evaluate activity response.');
  }
});

app.get('/api/activity/progress', (req: Request, res: Response) => {
  try {
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : 'default';
    res.json(getActivityProgress(sessionId));
  } catch (err: unknown) {
    sendApiError(res, 'activity/progress', err, 'Failed to load activity progress.');
  }
});

// AI Video Explanation Engine endpoints (Mode A Browser + Mode B optional external adapter)
app.post('/api/video/plan', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await planVideoLesson(req.body || {});
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'video/plan', err, 'Failed to plan educational video.');
  }
});

app.post('/api/video/render', rateLimit, (req: Request, res: Response) => {
  try {
    const job = renderVideoLesson(req.body || {});
    res.json(job);
  } catch (err: unknown) {
    sendApiError(res, 'video/render', err, 'Failed to render video.');
  }
});

app.get('/api/video/status/:id', (req: Request, res: Response) => {
  try {
    const job = getVideoStatus(req.params.id);
    res.json(job);
  } catch (err: unknown) {
    sendApiError(res, 'video/status', err, 'Failed to fetch video status.');
  }
});

// AI Assessment & Personalised Learning Engine endpoints
function extractStudentId(req: Request): string {
  const fromHeader = req.headers['x-student-id'];
  if (typeof fromHeader === 'string' && fromHeader.trim()) return fromHeader;
  const fromQuery = req.query.studentId;
  if (typeof fromQuery === 'string' && fromQuery.trim()) return fromQuery;
  const fromBody = (req.body as { studentId?: unknown } | undefined)?.studentId;
  if (typeof fromBody === 'string' && fromBody.trim()) return fromBody;
  return 'default_student';
}

app.post('/api/assessment/generate', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await generateAssessment({ ...(req.body || {}), studentId: extractStudentId(req) });
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'assessment/generate', err, 'Failed to generate assessment.');
  }
});

app.post('/api/assessment/evaluate', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await evaluateSingleAnswer({ ...(req.body || {}), studentId: extractStudentId(req) });
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'assessment/evaluate', err, 'Failed to evaluate answer.');
  }
});

app.post('/api/assessment/submit', rateLimit, async (req: Request, res: Response) => {
  try {
    const result = await submitFullAssessment({ ...(req.body || {}), studentId: extractStudentId(req) });
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'assessment/submit', err, 'Failed to submit assessment.');
  }
});

app.get('/api/assessment/history', (req: Request, res: Response) => {
  try {
    res.json({ student_id: extractStudentId(req), history: getStudentHistory(extractStudentId(req)) });
  } catch (err: unknown) {
    sendApiError(res, 'assessment/history', err, 'Failed to load assessment history.');
  }
});

app.get('/api/learning/profile', (req: Request, res: Response) => {
  try {
    res.json(getStudentProfile(extractStudentId(req)));
  } catch (err: unknown) {
    sendApiError(res, 'learning/profile', err, 'Failed to load learning profile.');
  }
});

app.get('/api/learning/progress', (req: Request, res: Response) => {
  try {
    res.json(getStudentProgress(extractStudentId(req)));
  } catch (err: unknown) {
    sendApiError(res, 'learning/progress', err, 'Failed to load learning progress.');
  }
});

app.get('/api/lesson-cache/stats', (_req: Request, res: Response) => {
  res.json(getLessonCacheStats());
});

app.get('/api/learning/recommendations', (req: Request, res: Response) => {
  try {
    res.json({ student_id: extractStudentId(req), recommendations: getStudentRecommendations(extractStudentId(req)) });
  } catch (err: unknown) {
    sendApiError(res, 'learning/recommendations', err, 'Failed to load recommendations.');
  }
});

app.post('/api/generate-simulator', rateLimit, async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as {
      topicText?: unknown;
      gradeLevel?: unknown;
      outputLanguage?: unknown;
      refineInstruction?: unknown;
      previousTitle?: unknown;
      previousSummary?: unknown;
      previousHtml?: unknown;
      file?: UploadedFilePayload;
    };

    const topicText = typeof body.topicText === 'string' ? body.topicText.trim() : '';
    const refineInstruction = typeof body.refineInstruction === 'string' ? body.refineInstruction.trim() : '';
    const gradeLevel =
      typeof body.gradeLevel === 'string' && ['Class 6–8', 'Class 9–10', 'Class 11–12'].includes(body.gradeLevel)
        ? body.gradeLevel
        : 'Class 9–10';
    const outputLanguage = body.outputLanguage === 'Tamil' ? 'Tamil' : 'English';

    if (topicText.length > MAX_TEXT_CHARS) {
      res.status(400).json({ error: `Text is too long. Please keep it under ${MAX_TEXT_CHARS.toLocaleString()} characters.` });
      return;
    }
    if (refineInstruction.length > MAX_REFINE_CHARS) {
      res.status(400).json({ error: 'Update instruction is too long. Please shorten it.' });
      return;
    }

    const inputBlocks: MultimodalInputBlock[] = [];

    // Validate optional uploaded file via shared processor
    const processedFile = validateAndProcessUploadedFile(body.file);
    if (processedFile) {
      inputBlocks.push(processedFile.block);
      if (processedFile.fileKind === 'image') {
        inputBlocks.push({
          type: 'text',
          text: `Uploaded image filename: ${processedFile.safeName}. Extract the topic, concepts, formulas, and diagrams from this image to build an interactive simulator.`,
        });
      } else if (processedFile.fileKind === 'pdf') {
        inputBlocks.push({
          type: 'text',
          text: `Uploaded PDF filename: ${processedFile.safeName}. Identify the main teachable concept from this document and turn it into an interactive simulator.`,
        });
      }
    }

    const isRefine = refineInstruction.length > 0 && typeof body.previousHtml === 'string' && body.previousHtml.length > 0;

    if (!isRefine && !topicText && inputBlocks.length === 0) {
      res.status(400).json({ error: 'Please upload a file or type a topic to convert into a simulator.' });
      return;
    }

    const promptParts: string[] = [
      `Target student level: ${gradeLevel}.`,
      `Output language for visible text, labels, explanations, and quiz: ${outputLanguage}.`,
    ];

    if (isRefine) {
      promptParts.push(
        `You are updating an existing LabTouch simulator titled "${String(body.previousTitle || '').slice(0, 120)}".`,
        `Previous summary: ${String(body.previousSummary || '').slice(0, 500)}`,
        `Teacher/student requested change: ${refineInstruction}`,
        `Here is the previous simulatorHtml to improve while keeping accurate math and all working features:\n${String(body.previousHtml).slice(0, 35_000)}`,
      );
    } else if (topicText) {
      promptParts.push(`Topic or notes from user:\n${topicText}`);
    }

    promptParts.push(
      'Build the interactive simulator now. Make sure the main SVG/Canvas diagram is visually clear, well-proportioned, properly labeled without overlaps, and genuinely interactive with immediate cause-and-effect updates.',
    );

    inputBlocks.push({ type: 'text', text: promptParts.join('\n\n') });

    const rawText = (
      await callStructuredAi({
        systemInstruction: SYSTEM_INSTRUCTION,
        inputBlocks,
        schema: RESPONSE_SCHEMA,
        thinkingLevel: 'medium',
        timeoutMs: GEMINI_TIMEOUT_MS,
      })
    ).trim();
    if (!rawText) {
      res.status(502).json({ error: 'The generator returned an empty response. Please try again.' });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stripMarkdownFences(rawText));
    } catch {
      res.status(502).json({ error: 'Could not read the generated simulator output. Please try again.' });
      return;
    }

    const result = validateAndNormalizeResult(parsed, gradeLevel);
    res.json(result);
  } catch (err: unknown) {
    sendApiError(res, 'generate-simulator', err, 'Failed to generate simulator.');
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LabTouch server running at http://localhost:${PORT}`);
  });
}

export { app };

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
