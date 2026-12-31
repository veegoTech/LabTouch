/**
 * LabTouch — Multi-Provider AI Adapter Tests (Ollama, Groq, OpenRouter)
 * Run with: npx tsx tests/providers.test.ts
 */

import assert from 'node:assert/strict';
import { callStructuredAi, getActiveProviderInfo } from '../server/providers.js';

function saveEnv(keys: string[]) {
  const backup: Record<string, string | undefined> = {};
  for (const k of keys) backup[k] = process.env[k];
  return () => {
    for (const k of keys) {
      if (backup[k] === undefined) delete process.env[k];
      else process.env[k] = backup[k];
    }
  };
}

async function run() {
  const restore = saveEnv([
    'AI_PROVIDER',
    'GROQ_API_KEY',
    'OPENROUTER_API_KEY',
    'OLLAMA_ENABLED',
    'OLLAMA_MODEL',
    'OLLAMA_BASE_URL',
    'GEMINI_API_KEY',
  ]);

  let passed = 0;
  const check = (name: string) => {
    passed++;
    console.log(`PASS [${passed}]: ${name}`);
  };

  try {
    // 1. Auto priority: Groq > OpenRouter > Ollama > Gemini
    delete process.env.AI_PROVIDER;
    process.env.GEMINI_API_KEY = 'g-key';
    process.env.OLLAMA_ENABLED = 'true';
    process.env.OPENROUTER_API_KEY = 'or-key';
    process.env.GROQ_API_KEY = 'gr-key';
    assert.equal(getActiveProviderInfo().provider, 'groq');
    delete process.env.GROQ_API_KEY;
    assert.equal(getActiveProviderInfo().provider, 'openrouter');
    delete process.env.OPENROUTER_API_KEY;
    assert.equal(getActiveProviderInfo().provider, 'ollama');
    delete process.env.OLLAMA_ENABLED;
    assert.equal(getActiveProviderInfo().provider, 'gemini');
    check('Auto provider priority: Groq -> OpenRouter -> Ollama -> Gemini');

    // 2. Ollama request formatting (no auth header, /v1/chat/completions)
    let ollamaUrl = '';
    let ollamaHeaders: Record<string, string> = {};
    const ollamaOut = await callStructuredAi({
      systemInstruction: 'Analyze',
      inputBlocks: [{ type: 'text', text: 'Photosynthesis' }],
      schema: { type: 'object' },
      providerOverride: {
        configured: true,
        provider: 'ollama',
        model: 'gemma3:4b',
        supportsPdf: false,
        supportsImages: true,
        supportedMimeTypes: ['text/plain', 'image/png'],
        baseUrl: 'http://localhost:11434',
      },
      fetchImpl: async (url, init) => {
        ollamaUrl = String(url);
        ollamaHeaders = (init?.headers || {}) as Record<string, string>;
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    });
    assert.equal(ollamaUrl, 'http://localhost:11434/v1/chat/completions');
    assert.equal(ollamaHeaders.Authorization, undefined);
    assert.equal(ollamaOut, '{"ok":true}');
    check('Ollama sends OpenAI-compatible request without API key');

    // 3. Groq Bearer header + response_format retry fallback
    process.env.GROQ_API_KEY = 'test-groq-key';
    let groqCalls = 0;
    let secondBodyHasFormat = true;
    const groqOut = await callStructuredAi({
      systemInstruction: 'Analyze',
      inputBlocks: [{ type: 'text', text: 'Newton laws' }],
      schema: { type: 'object' },
      providerOverride: {
        configured: true,
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        supportsPdf: false,
        supportsImages: false,
        supportedMimeTypes: ['text/plain'],
        baseUrl: 'https://api.groq.com/openai/v1',
      },
      fetchImpl: async (url, init) => {
        groqCalls++;
        assert.equal(String(url), 'https://api.groq.com/openai/v1/chat/completions');
        const h = (init?.headers || {}) as Record<string, string>;
        assert.equal(h.Authorization, 'Bearer test-groq-key');
        const b = JSON.parse(String(init?.body || '{}'));
        if (groqCalls === 1) {
          assert.deepEqual(b.response_format, { type: 'json_object' });
          return new Response('{"error":"response_format json_object unsupported"}', { status: 400 });
        }
        secondBodyHasFormat = 'response_format' in b;
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '{"ok":"fallback"}' } }] }),
          { status: 200 },
        );
      },
    });
    assert.equal(groqCalls, 2);
    assert.equal(secondBodyHasFormat, false);
    assert.equal(groqOut, '{"ok":"fallback"}');
    check('Groq Bearer auth + automatic retry when response_format rejected');

    // 4. OpenRouter headers + image_url payload
    process.env.OPENROUTER_API_KEY = 'test-or-key';
    let orBody: Record<string, unknown> = {};
    const orOut = await callStructuredAi({
      systemInstruction: 'Analyze',
      inputBlocks: [
        { type: 'image', mime_type: 'image/png', data: 'iVBORw0KGgo=' },
        { type: 'text', text: 'Explain diagram' },
      ],
      schema: { type: 'object' },
      providerOverride: {
        configured: true,
        provider: 'openrouter',
        model: 'meta-llama/llama-3.3-70b-instruct:free',
        supportsPdf: false,
        supportsImages: true,
        supportedMimeTypes: ['text/plain', 'image/png'],
        baseUrl: 'https://openrouter.ai/api/v1',
      },
      fetchImpl: async (url, init) => {
        assert.equal(String(url), 'https://openrouter.ai/api/v1/chat/completions');
        const h = (init?.headers || {}) as Record<string, string>;
        assert.equal(h.Authorization, 'Bearer test-or-key');
        assert.equal(h['X-Title'], 'LabTouch');
        orBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '{"ok":"or"}' } }] }),
          { status: 200 },
        );
      },
    });
    assert.equal(orOut, '{"ok":"or"}');
    const msgs = orBody.messages as Array<{ role: string; content: unknown }>;
    assert.ok(Array.isArray(msgs[1].content));
    check('OpenRouter auth headers + multimodal image_url encoding');

    // 5. Honest PDF rejection on non-Gemini providers
    await assert.rejects(
      () =>
        callStructuredAi({
          systemInstruction: 'Analyze',
          inputBlocks: [{ type: 'document', mime_type: 'application/pdf', data: 'JVBERi0xLjQ=' }],
          schema: { type: 'object' },
          providerOverride: {
            configured: true,
            provider: 'ollama',
            model: 'gemma3:4b',
            supportsPdf: false,
            supportsImages: true,
            supportedMimeTypes: ['text/plain', 'image/png'],
            baseUrl: 'http://localhost:11434',
          },
        }),
      /Raw PDF uploads are not directly supported by ollama/,
    );
    check('Non-Gemini providers reject raw PDF honestly with 400');

    // 6. Friendly Ollama unreachable error
    await assert.rejects(
      () =>
        callStructuredAi({
          systemInstruction: 'Analyze',
          inputBlocks: [{ type: 'text', text: 'Hi' }],
          schema: { type: 'object' },
          providerOverride: {
            configured: true,
            provider: 'ollama',
            model: 'gemma3:4b',
            supportsPdf: false,
            supportsImages: true,
            supportedMimeTypes: ['text/plain'],
            baseUrl: 'http://localhost:11434',
          },
          fetchImpl: async () => {
            throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
          },
        }),
      /Cannot reach local Ollama server/,
    );
    check('Ollama unreachable returns clear startup instructions');

    console.log(`\nALL ${passed} PROVIDER ADAPTER CHECKS PASSED.`);
  } finally {
    restore();
  }
}

run().catch((err) => {
  console.error('PROVIDER TEST FAILED:', err);
  process.exit(1);
});
