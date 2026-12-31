/**
 * LabTouch — Shared Server Configuration, Security & Multimodal Input Helpers
 * Reused across /api/health, /api/generate-simulator, and /api/concept/analyze.
 */

import dotenv from 'dotenv';
import { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Load .env.local first (matching README instructions), then .env as fallback
const envLocalPath = path.resolve(ROOT_DIR, '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
}
dotenv.config({ path: path.resolve(ROOT_DIR, '.env') });

export const PORT = Number(process.env.PORT) || 3000;
export const IS_PROD = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
export const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 60_000;
export const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX) || 20;
export const RATE_LIMIT_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000;

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB decoded
export const MAX_TEXT_CHARS = 20_000;
export const MAX_REFINE_CHARS = 2_000;

export const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
export const DOC_MIMES = new Set(['application/pdf']);
export const TEXT_MIMES = new Set(['text/plain', 'text/markdown', 'text/csv']);

export interface UploadedFilePayload {
  name?: string;
  mimeType?: string;
  dataBase64?: string;
}

export type MultimodalInputBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'document'; mime_type: string; data: string };

export type HttpError = Error & { status?: number; statusCode?: number; code?: string };

export function createHttpError(status: number, message: string, code?: string): HttpError {
  return Object.assign(new Error(message), { status, code });
}

export function isAiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw createHttpError(
      503,
      'GEMINI_API_KEY is not configured. Add it to .env.local or Settings > Secrets.',
      'AI_NOT_CONFIGURED',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'labtouch-studio' } },
  });
}

export function estimateBase64Bytes(b64: string): number {
  const clean = b64.replace(/\s+/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

export function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function sanitizeMime(mime?: string, fileName?: string): string {
  const lower = (mime || '').toLowerCase().split(';')[0].trim();
  if (lower) return lower;
  const ext = (fileName || '').toLowerCase().split('.').pop() || '';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'md') return 'text/markdown';
  if (ext === 'csv') return 'text/csv';
  if (ext === 'txt') return 'text/plain';
  return '';
}

export function matchesMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 4) return false;
  if (mime === 'application/pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return true;
}

export interface ProcessedFileResult {
  block: MultimodalInputBlock;
  fileKind: 'image' | 'pdf' | 'notes';
  safeName: string;
  mimeType: string;
  byteSize: number;
  decodedText?: string;
}

export function validateAndProcessUploadedFile(file?: UploadedFilePayload): ProcessedFileResult | null {
  if (!file || (!file.dataBase64 && !file.name)) return null;

  if (typeof file.dataBase64 !== 'string' || !file.dataBase64.trim()) {
    throw createHttpError(400, 'Uploaded file appears to be empty.', 'EMPTY_FILE');
  }

  const cleanBase64 = file.dataBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const byteSize = estimateBase64Bytes(cleanBase64);
  if (byteSize <= 0) {
    throw createHttpError(400, 'Uploaded file appears to be empty.', 'EMPTY_FILE');
  }
  if (byteSize > MAX_FILE_BYTES) {
    throw createHttpError(400, 'File is too large. Please upload a file under 10 MB.', 'FILE_TOO_LARGE');
  }

  const mime = sanitizeMime(file.mimeType, file.name);
  const safeName = (file.name || 'uploaded-file').replace(/[^\w.\- ]/g, '').slice(0, 80) || 'uploaded-file';

  if (IMAGE_MIMES.has(mime)) {
    const decodedBuf = Buffer.from(cleanBase64, 'base64');
    if (!matchesMagicBytes(decodedBuf, mime)) {
      throw createHttpError(400, 'Uploaded image content does not match its declared file type.', 'INVALID_FILE_CONTENT');
    }
    return {
      block: { type: 'image', mime_type: mime, data: cleanBase64 },
      fileKind: 'image',
      safeName,
      mimeType: mime,
      byteSize,
    };
  }

  if (DOC_MIMES.has(mime)) {
    const decodedBuf = Buffer.from(cleanBase64, 'base64');
    if (!matchesMagicBytes(decodedBuf, mime)) {
      throw createHttpError(400, 'Uploaded file is not a valid PDF document.', 'INVALID_FILE_CONTENT');
    }
    return {
      block: { type: 'document', mime_type: mime, data: cleanBase64 },
      fileKind: 'pdf',
      safeName,
      mimeType: mime,
      byteSize,
    };
  }

  if (TEXT_MIMES.has(mime)) {
    const decodedText = Buffer.from(cleanBase64, 'base64').toString('utf-8').slice(0, MAX_TEXT_CHARS).trim();
    if (!decodedText) {
      throw createHttpError(400, 'Uploaded text file appears to be empty.', 'EMPTY_FILE');
    }
    return {
      block: { type: 'text', text: `Uploaded notes (${safeName}):\n\n${decodedText}` },
      fileKind: 'notes',
      safeName,
      mimeType: mime,
      byteSize,
      decodedText,
    };
  }

  throw createHttpError(
    400,
    'Unsupported file type. Upload a PDF, PNG/JPG/WebP image, or TXT/MD/CSV notes file.',
    'UNSUPPORTED_FILE_TYPE',
  );
}

const rateBuckets = new Map<string, number[]>();

export function rateLimit(req: Request, res: Response, next: NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (rateBuckets.get(ip) || []).filter((t) => t > windowStart);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    res.status(429).json({
      error: 'Too many requests. Please wait a minute and try again.',
    });
    return;
  }
  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  next();
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(createHttpError(504, `${label} timed out after ${Math.round(ms / 1000)}s.`, 'TIMEOUT'));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function sendApiError(res: Response, logTag: string, err: unknown, fallbackMessage: string) {
  const errorObj = err as { status?: number; message?: string; statusCode?: number; code?: string };
  const status = typeof errorObj.status === 'number' ? errorObj.status : errorObj.statusCode || 500;
  const msg = errorObj.message || fallbackMessage;
  console.error(`[${logTag}]`, status, msg);

  if (status === 400 && /API_KEY/i.test(msg)) {
    res.status(400).json({ error: 'Invalid API key. Please check Settings > Secrets or .env.local.' });
    return;
  }
  if (status === 403) {
    if (/free tier is not available|billing/i.test(msg)) {
      res.status(403).json({
        error:
          'The Gemini API free tier is not available for this project. Please select a billing-enabled API key and try again.',
      });
      return;
    }
    res.status(403).json({ error: 'Permission denied for the API key. Please check Settings > Secrets or .env.local.' });
    return;
  }
  if (status === 429) {
    res.status(429).json({ error: 'Too many requests or quota reached. Please wait a moment and try again.' });
    return;
  }

  const safeStatus = status >= 400 && status < 600 ? status : 500;
  res.status(safeStatus).json({
    error: msg,
    ...(errorObj.code ? { code: errorObj.code } : {}),
  });
}
