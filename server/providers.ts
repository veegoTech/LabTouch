/**
 * LabTouch — Plug-and-Play Multi-Provider AI Adapter
 * Supports:
 *   - Ollama      (100% free local, OpenAI-compatible API, no API key needed)
 *   - Groq        (free cloud tier, fast OpenAI-compatible API)
 *   - OpenRouter  (free cloud models, OpenAI-compatible API)
 *   - Gemini      (@google/genai SDK, supports PDF + image + text)
 *
 * Reused by both POST /api/concept/analyze and POST /api/generate-simulator.
 */

import { createHash } from 'node:crypto';
import { getSharedCachedLesson, setSharedCachedLesson } from './lesson-cache.js';
import {
  DOC_MIMES,
  GEMINI_MODEL,
  GEMINI_TIMEOUT_MS,
  IMAGE_MIMES,
  TEXT_MIMES,
  createHttpError,
  getGeminiClient,
  isAiConfigured as isGeminiKeySet,
  withTimeout,
  type MultimodalInputBlock,
} from './shared.js';

export type AiProviderName = 'ollama' | 'groq' | 'openrouter' | 'gemini';

export interface ActiveProviderInfo {
  configured: boolean;
  provider: AiProviderName | null;
  model: string | null;
  supportsPdf: boolean;
  supportsImages: boolean;
  supportedMimeTypes: string[];
  baseUrl?: string;
}

const DEFAULT_OLLAMA_URL = 'http://localhost:11434';
const DEFAULT_OLLAMA_MODEL = 'gemma3:4b';
const DEFAULT_GROQ_URL = 'https://api.groq.com/openai/v1';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-20b';
const DEFAULT_OPENROUTER_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_OPENROUTER_MODEL = 'nvidia/nemotron-3.5-lightning:free';

function isValidKey(val?: string): boolean {
  const trimmed = val?.trim();
  return Boolean(trimmed && !/^MY_.*_KEY$/i.test(trimmed));
}

function getOllamaUrl(): string {
  return (process.env.OLLAMA_BASE_URL?.trim() || DEFAULT_OLLAMA_URL).replace(/\/+$/, '');
}

function getGroqUrl(): string {
  return (process.env.GROQ_BASE_URL?.trim() || DEFAULT_GROQ_URL).replace(/\/+$/, '');
}

function getOpenRouterUrl(): string {
  return (process.env.OPENROUTER_BASE_URL?.trim() || DEFAULT_OPENROUTER_URL).replace(/\/+$/, '');
}

export function getActiveProviderInfo(): ActiveProviderInfo {
  const requested = (process.env.AI_PROVIDER?.trim().toLowerCase() || 'auto') as
    | AiProviderName
    | 'auto';

  const makeInfo = (provider: AiProviderName, configured: boolean): ActiveProviderInfo => {
    if (!configured) {
      return {
        configured: false,
        provider: null,
        model: null,
        supportsPdf: false,
        supportsImages: false,
        supportedMimeTypes: [...TEXT_MIMES],
      };
    }

    if (provider === 'ollama') {
      return {
        configured: true,
        provider: 'ollama',
        model: process.env.OLLAMA_MODEL?.trim() || DEFAULT_OLLAMA_MODEL,
        supportsPdf: false,
        supportsImages: true,
        supportedMimeTypes: [...TEXT_MIMES, ...IMAGE_MIMES],
        baseUrl: getOllamaUrl(),
      };
    }

    if (provider === 'groq') {
      return {
        configured: true,
        provider: 'groq',
        model: process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL,
        supportsPdf: false,
        supportsImages: false,
        supportedMimeTypes: [...TEXT_MIMES],
        baseUrl: getGroqUrl(),
      };
    }

    if (provider === 'openrouter') {
      return {
        configured: true,
        provider: 'openrouter',
        model: process.env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL,
        supportsPdf: false,
        supportsImages: true,
        supportedMimeTypes: [...TEXT_MIMES, ...IMAGE_MIMES],
        baseUrl: getOpenRouterUrl(),
      };
    }

    return {
      configured: true,
      provider: 'gemini',
      model: GEMINI_MODEL,
      supportsPdf: true,
      supportsImages: true,
      supportedMimeTypes: [...TEXT_MIMES, ...DOC_MIMES, ...IMAGE_MIMES],
    };
  };

  if (requested === 'ollama') return makeInfo('ollama', true);
  if (requested === 'groq') return makeInfo('groq', isValidKey(process.env.GROQ_API_KEY));
  if (requested === 'openrouter') return makeInfo('openrouter', isValidKey(process.env.OPENROUTER_API_KEY));
  if (requested === 'gemini') return makeInfo('gemini', isGeminiKeySet());

  // Auto priority: free cloud keys first, then explicit Ollama, then Gemini
  if (isValidKey(process.env.GROQ_API_KEY)) return makeInfo('groq', true);
  if (isValidKey(process.env.OPENROUTER_API_KEY)) return makeInfo('openrouter', true);
  if (process.env.OLLAMA_ENABLED === 'true' || Boolean(process.env.OLLAMA_MODEL?.trim())) {
    return makeInfo('ollama', true);
  }
  if (isGeminiKeySet()) return makeInfo('gemini', true);

  return {
    configured: false,
    provider: null,
    model: null,
    supportsPdf: false,
    supportsImages: false,
    supportedMimeTypes: [...TEXT_MIMES],
  };
}

export interface StructuredAiCallParams {
  systemInstruction: string;
  inputBlocks: MultimodalInputBlock[];
  schema: Record<string, unknown>;
  thinkingLevel?: 'low' | 'medium' | 'high';
  timeoutMs?: number;
  /** Optional override for unit testing or explicit provider selection */
  providerOverride?: ActiveProviderInfo;
  /** Optional fetch implementation for unit testing */
  fetchImpl?: typeof fetch;
}

type OpenAiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

/**
 * Converts a verbose JSON Schema into a compact TypeScript-like shape hint.
 * Cuts system-prompt token usage by ~55–70% on OpenAI-compatible providers
 * (Groq, OpenRouter, Ollama) while preserving every key, type, and enum.
 */
export function compactSchemaHint(schema: Record<string, unknown> | unknown): string {
  if (!schema || typeof schema !== 'object') return 'any';
  const s = schema as Record<string, unknown>;

  if (Array.isArray(s.enum)) {
    return s.enum.map((v) => (v === null ? 'null' : JSON.stringify(v))).join('|');
  }

  const rawType = s.type;
  if (Array.isArray(rawType)) {
    return rawType
      .map((t) => compactSchemaHint({ ...s, type: t }))
      .join('|');
  }

  if (rawType === 'object' && s.properties && typeof s.properties === 'object') {
    const req = new Set(Array.isArray(s.required) ? s.required.map(String) : []);
    const entries = Object.entries(s.properties as Record<string, unknown>).map(([k, v]) => {
      const opt = req.size > 0 && !req.has(k) ? '?' : '';
      return `${k}${opt}:${compactSchemaHint(v)}`;
    });
    return `{${entries.join(',')}}`;
  }

  if (rawType === 'array') {
    return `[${compactSchemaHint(s.items || {})}]`;
  }

  if (rawType === 'string') return 'str';
  if (rawType === 'integer') return 'int';
  if (rawType === 'number') return 'num';
  if (rawType === 'boolean') return 'bool';
  if (rawType === 'null') return 'null';
  return 'any';
}

function parseRetryDelayMs(resp: Response, errBody: string, attempt: number): number | null {
  const MAX_WAIT_MS = 6_000;
  const headerVal = resp.headers.get('retry-after');
  if (headerVal) {
    const sec = Number(headerVal);
    if (Number.isFinite(sec) && sec > 0) {
      return sec * 1000 <= MAX_WAIT_MS ? Math.ceil(sec * 1000) + 200 : null;
    }
  }
  const msMatch = errBody.match(/try again in\s+(\d+(?:\.\d+)?)\s*ms/i);
  if (msMatch) {
    const ms = Number(msMatch[1]);
    if (Number.isFinite(ms) && ms > 0) {
      return ms <= MAX_WAIT_MS ? Math.ceil(ms) + 200 : null;
    }
  }
  const secMatch = errBody.match(/try again in\s+(\d+(?:\.\d+)?)\s*s\b/i);
  if (secMatch) {
    const ms = Number(secMatch[1]) * 1000;
    if (Number.isFinite(ms) && ms > 0) {
      return ms <= MAX_WAIT_MS ? Math.ceil(ms) + 200 : null;
    }
  }
  // Single gentle fallback backoff when provider gives no hint (2s)
  return attempt === 0 ? 2_000 : null;
}

function buildAiCacheKey(info: ActiveProviderInfo, params: StructuredAiCallParams): string | null {
  // Never cache binary image/PDF uploads or injected mock calls
  if (params.inputBlocks.some((b) => b.type !== 'text')) return null;
  if (params.fetchImpl) return null;
  const textPayload = params.inputBlocks
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('\n---\n')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const h = createHash('sha256');
  h.update(`${info.provider}|${info.model}|${params.systemInstruction}|${textPayload}`);
  return h.digest('hex');
}

function getCachedAi(key: string): string | null {
  return getSharedCachedLesson(key);
}

function setCachedAi(key: string, text: string, info: ActiveProviderInfo): void {
  setSharedCachedLesson(key, text, {
    provider: info.provider || 'unknown',
    model: info.model || 'unknown',
  });
}

function buildOpenAiMessages(
  systemInstruction: string,
  inputBlocks: MultimodalInputBlock[],
  schema: Record<string, unknown>,
  provider: AiProviderName,
  supportsImages: boolean,
): Array<{ role: 'system' | 'user'; content: string | OpenAiContentPart[] }> {
  const hasPdf = inputBlocks.some((b) => b.type === 'document');
  if (hasPdf) {
    throw createHttpError(
      400,
      `Raw PDF uploads are not directly supported by ${provider}. Paste the PDF text, upload a TXT/MD/CSV file, or switch AI_PROVIDER=gemini.`,
      'PDF_UNSUPPORTED_BY_PROVIDER',
    );
  }

  const hasImage = inputBlocks.some((b) => b.type === 'image');
  if (hasImage && !supportsImages) {
    throw createHttpError(
      400,
      `Image uploads are not supported by the current ${provider} model configuration. Use text notes or switch to a vision-capable provider/model.`,
      'IMAGE_UNSUPPORTED_BY_PROVIDER',
    );
  }

  const schemaNote =
    '\n\nOUTPUT JSON ONLY (no prose/fences). Required shape:\n' + compactSchemaHint(schema);

  const systemContent = systemInstruction + schemaNote;

  if (!hasImage) {
    const combinedText = inputBlocks
      .filter((b): b is { type: 'text'; text: string } => b.type === 'text')
      .map((b) => b.text)
      .join('\n\n');
    return [
      { role: 'system', content: systemContent },
      { role: 'user', content: combinedText },
    ];
  }

  const parts: OpenAiContentPart[] = inputBlocks.map((block) => {
    if (block.type === 'image') {
      return {
        type: 'image_url',
        image_url: { url: `data:${block.mime_type};base64,${block.data}` },
      };
    }
    if (block.type === 'text') {
      return { type: 'text', text: block.text };
    }
    return { type: 'text', text: '' };
  });

  return [
    { role: 'system', content: systemContent },
    { role: 'user', content: parts },
  ];
}

async function callOpenAiCompatible(
  info: ActiveProviderInfo,
  params: StructuredAiCallParams,
): Promise<string> {
  const provider = info.provider as Exclude<AiProviderName, 'gemini'>;
  const fetchFn = params.fetchImpl || fetch;
  const timeoutMs = params.timeoutMs || GEMINI_TIMEOUT_MS;
  const baseUrl = info.baseUrl || DEFAULT_OLLAMA_URL;
  const endpoint = `${baseUrl}/chat/completions`.replace(/\/v1\/v1\//, '/v1/');
  const url = provider === 'ollama' ? `${baseUrl}/v1/chat/completions` : endpoint;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (provider === 'groq') {
    headers.Authorization = `Bearer ${process.env.GROQ_API_KEY?.trim() || ''}`;
  } else if (provider === 'openrouter') {
    headers.Authorization = `Bearer ${process.env.OPENROUTER_API_KEY?.trim() || ''}`;
    headers['HTTP-Referer'] = process.env.APP_URL?.trim() || 'http://localhost:3000';
    headers['X-Title'] = 'LabTouch';
  }

  const messages = buildOpenAiMessages(
    params.systemInstruction,
    params.inputBlocks,
    params.schema,
    provider,
    info.supportsImages,
  );

  const sendRequest = async (includeJsonFormat: boolean): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const maxTokens =
        provider === 'openrouter'
          ? 3000
          : params.thinkingLevel === 'high'
            ? 2400
            : params.thinkingLevel === 'medium'
              ? 1800
              : 1400;
      const payload: Record<string, unknown> = {
        model: info.model,
        messages,
        temperature: 0.2,
        max_tokens: maxTokens,
      };
      if (provider === 'groq' && /gpt-oss/i.test(info.model || '')) {
        payload.reasoning_effort = 'low';
      }
      if (provider === 'openrouter') {
        payload.reasoning = { enabled: false };
      }
      if (includeJsonFormat) {
        payload.response_format = { type: 'json_object' };
      }
      return await fetchFn(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (err: unknown) {
      const e = err as { name?: string; message?: string; cause?: { code?: string } };
      if (e.name === 'AbortError') {
        throw createHttpError(504, `${provider} request timed out after ${Math.round(timeoutMs / 1000)}s.`, 'TIMEOUT');
      }
      if (provider === 'ollama' && /ECONNREFUSED|fetch failed/i.test(`${e.message || ''} ${e.cause?.code || ''}`)) {
        throw createHttpError(
          503,
          `Cannot reach local Ollama server at ${baseUrl}. Make sure Ollama is installed and running ("ollama serve"), and pull the model ("ollama pull ${info.model}").`,
          'OLLAMA_UNREACHABLE',
        );
      }
      throw createHttpError(502, `${provider} network error: ${e.message || 'Unknown error'}`, 'PROVIDER_NETWORK_ERROR');
    } finally {
      clearTimeout(timer);
    }
  };

  let resp = await sendRequest(true);
  // Automatic retry-after backoff on 429 (up to 2 retries, respects header + Groq body hints)
  for (let retry = 0; retry < 2 && resp.status === 429; retry++) {
    const errBody = await resp.clone().text();
    const waitMs = parseRetryDelayMs(resp, errBody, retry);
    if (waitMs === null) break;
    await new Promise((r) => setTimeout(r, waitMs));
    resp = await sendRequest(true);
  }
  // Some free/local models reject or fail strict response_format: { type: 'json_object' } — retry once without it
  if (resp.status === 400) {
    const errText = await resp.text();
    if (/response_format|json_object|json_validate_failed|failed to generate json|unsupported/i.test(errText)) {
      resp = await sendRequest(false);
    } else {
      throw createHttpError(400, `${provider} API error: ${errText.slice(0, 300)}`, 'PROVIDER_BAD_REQUEST');
    }
  }

  if (!resp.ok) {
    const errText = await resp.text();
    let message = errText.slice(0, 320);
    try {
      const parsedErr = JSON.parse(errText) as { error?: { message?: string } | string };
      if (typeof parsedErr.error === 'string') message = parsedErr.error;
      else if (parsedErr.error?.message) message = parsedErr.error.message;
    } catch {
      // Keep raw snippet
    }
    throw createHttpError(resp.status >= 400 && resp.status < 600 ? resp.status : 502, `${provider}: ${message}`);
  }

  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  return data.choices?.[0]?.message?.content?.trim() || '';
}

export async function callStructuredAi(params: StructuredAiCallParams): Promise<string> {
  const info = params.providerOverride || getActiveProviderInfo();
  if (!info.configured || !info.provider) {
    throw createHttpError(
      503,
      'No AI provider is configured. Set AI_PROVIDER=ollama (free local), GROQ_API_KEY, OPENROUTER_API_KEY, or a billing-enabled GEMINI_API_KEY in .env.local.',
      'AI_NOT_CONFIGURED',
    );
  }

  const cacheKey = buildAiCacheKey(info, params);
  if (cacheKey) {
    const cached = getCachedAi(cacheKey);
    if (cached) return cached;
  }

  let output = '';
  if (info.provider === 'gemini') {
    const ai = getGeminiClient();
    const interaction = await withTimeout(
      ai.interactions.create({
        model: info.model || GEMINI_MODEL,
        input: params.inputBlocks,
        system_instruction: params.systemInstruction,
        generation_config: {
          thinking_level: params.thinkingLevel || 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
        store: false,
      }),
      params.timeoutMs || GEMINI_TIMEOUT_MS,
      'Gemini API request',
    );
    output = interaction.output_text?.trim() || '';
  } else {
    output = await callOpenAiCompatible(info, params);
  }

  if (cacheKey && output) {
    // Only cache syntactically valid JSON so truncated responses are never poisoned in cache
    try {
      const cleaned = output.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      JSON.parse(cleaned);
      setCachedAi(cacheKey, output, info);
    } catch {
      // Do not cache malformed/truncated AI output
    }
  }
  return output;
}
