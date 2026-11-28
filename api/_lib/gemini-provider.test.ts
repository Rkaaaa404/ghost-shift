import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProviderError } from '../../src/engine/narrator/providers/provider';
import { NARRATOR_RESPONSE_JSON_SCHEMA } from '../../src/engine/narrator/schema';
import { createGeminiProvider, MODEL_THINKING } from './gemini-provider';

// The real environment must never influence these tests.
beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubEnv('GOOGLE_API_KEY', '');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const SENTINEL = 'AIza' + 'S'.repeat(35);
const PROMPT = { system: 'SYSTEM TEXT', user: 'USER TEXT' };
const GOOD =
  '{"claims":[{"text":"x","evidence_ids":["EV-SPD-015610"]}],"unsupported":false}';

interface Captured {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

function okResponse(text: string): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        { content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' },
      ],
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

function makeFetch(respond: () => Response): {
  fetch: typeof fetch;
  calls: Captured[];
} {
  const calls: Captured[] = [];
  const f = (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => {
      headers[k] = v;
    });
    calls.push({
      url: input instanceof Request ? input.url : String(input),
      headers,
      body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
    });
    return Promise.resolve(respond());
  };
  return { fetch: f as typeof fetch, calls };
}

function propertiesText(e: unknown): string {
  const err = e as Error;
  return [
    String(err),
    err.message,
    JSON.stringify(
      Object.getOwnPropertyNames(err).map((k) => [
        k,
        k === 'stack' ? '' : (err as unknown as Record<string, unknown>)[k],
      ]),
    ),
    String((err as { cause?: unknown }).cause ?? ''),
  ].join('\n');
}

describe('createGeminiProvider', () => {
  it('lists the thinking allow-list from the design', () => {
    expect(MODEL_THINKING).toEqual({
      'gemini-3.6-flash': 'MINIMAL',
      'gemini-3.8-flash': 'LOW',
      'gemini-3.5-flash-lite': 'MINIMAL',
    });
  });

  it.each([undefined, ''])(
    'throws a config error and never calls fetch when the key is %j',
    (apiKey) => {
      const { fetch, calls } = makeFetch(() => okResponse(GOOD));
      expect(() =>
        createGeminiProvider({
          apiKey,
          model: 'gemini-3.6-flash',
          fetch,
        }),
      ).toThrowError(ProviderError);
      expect(calls).toHaveLength(0);
    },
  );

  it('throws a config error for an unknown model', () => {
    const { fetch, calls } = makeFetch(() => okResponse(GOOD));
    try {
      createGeminiProvider({
        apiKey: SENTINEL,
        model: 'gemini-9-ultra',
        fetch,
      });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ProviderError);
      expect((e as ProviderError).code).toBe('config');
      expect(propertiesText(e)).not.toContain('gemini-9-ultra');
    }
    expect(calls).toHaveLength(0);
  });

  it('sends the configured settings and returns the text', async () => {
    const { fetch, calls } = makeFetch(() => okResponse(GOOD));
    const provider = createGeminiProvider({
      apiKey: SENTINEL,
      model: 'gemini-3.8-flash',
      fetch,
    });
    const text = await provider.generate(PROMPT, new AbortController().signal);
    expect(text).toBe(GOOD);
    expect(provider.id).toBe('gemini');
    expect(provider.model).toBe('gemini-3.8-flash');
    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.url).toContain('gemini-3.8-flash');
    const body = call.body as {
      contents: { parts: { text: string }[] }[];
      systemInstruction: { parts: { text: string }[] };
      generationConfig: Record<string, unknown>;
    };
    expect(body.contents[0]!.parts[0]!.text).toBe('USER TEXT');
    expect(body.systemInstruction.parts[0]!.text).toBe('SYSTEM TEXT');
    expect(body.generationConfig).toMatchObject({
      responseMimeType: 'application/json',
      temperature: 0.2,
      maxOutputTokens: 512,
      candidateCount: 1,
      thinkingConfig: { thinkingLevel: 'LOW' },
    });
    expect(body.generationConfig.responseJsonSchema).toEqual(
      NARRATOR_RESPONSE_JSON_SCHEMA,
    );
    // The key travels in a header, never in the body or URL.
    expect(JSON.stringify(body)).not.toContain(SENTINEL);
    expect(call.url).not.toContain(SENTINEL);
  });

  it('sends no server deadline header without timeoutMs (the API rejects deadlines under 10 s; narrate() times each attempt)', async () => {
    const { fetch, calls } = makeFetch(() => okResponse(GOOD));
    const provider = createGeminiProvider({
      apiKey: SENTINEL,
      model: 'gemini-3.6-flash',
      fetch,
    });
    await provider.generate(PROMPT, new AbortController().signal);
    expect(Object.keys(calls[0]!.headers)).not.toContain('x-server-timeout');
  });

  it('uses MINIMAL thinking for the default model', async () => {
    const { fetch, calls } = makeFetch(() => okResponse(GOOD));
    const provider = createGeminiProvider({
      apiKey: SENTINEL,
      model: 'gemini-3.6-flash',
      fetch,
    });
    await provider.generate(PROMPT, new AbortController().signal);
    const gen = (
      calls[0]!.body as { generationConfig: Record<string, unknown> }
    ).generationConfig;
    expect(gen.thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });
  });

  it('does not retry a failed request', async () => {
    const { fetch, calls } = makeFetch(
      () => new Response('{"error":{"message":"boom"}}', { status: 500 }),
    );
    const provider = createGeminiProvider({
      apiKey: SENTINEL,
      model: 'gemini-3.6-flash',
      fetch,
    });
    await expect(
      provider.generate(PROMPT, new AbortController().signal),
    ).rejects.toBeInstanceOf(ProviderError);
    expect(calls).toHaveLength(1);
  });

  it('maps a 500 to provider-error without key or response text (sentinel)', async () => {
    const { fetch } = makeFetch(
      () =>
        new Response(
          JSON.stringify({
            error: { code: 500, message: `bad key ${SENTINEL} ECHO-BODY` },
          }),
          { status: 500, headers: { 'content-type': 'application/json' } },
        ),
    );
    const provider = createGeminiProvider({
      apiKey: SENTINEL,
      model: 'gemini-3.6-flash',
      fetch,
    });
    let caught: unknown;
    try {
      await provider.generate(PROMPT, new AbortController().signal);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ProviderError);
    expect((caught as ProviderError).code).toBe('provider-error');
    const text = propertiesText(caught);
    expect(text).not.toContain(SENTINEL);
    expect(text).not.toContain('ECHO-BODY');
    expect(text).not.toContain('bad key');
    expect((caught as { cause?: unknown }).cause).toBeUndefined();
  });

  it('maps a fetch that throws the key to provider-error', async () => {
    const provider = createGeminiProvider({
      apiKey: SENTINEL,
      model: 'gemini-3.6-flash',
      fetch: (() => Promise.reject(new Error(SENTINEL))) as typeof fetch,
    });
    let caught: unknown;
    try {
      await provider.generate(PROMPT, new AbortController().signal);
    } catch (e) {
      caught = e;
    }
    expect((caught as ProviderError).code).toBe('provider-error');
    expect(propertiesText(caught)).not.toContain(SENTINEL);
  });

  it('maps an empty response to empty', async () => {
    const { fetch } = makeFetch(
      () =>
        new Response(JSON.stringify({ candidates: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    const provider = createGeminiProvider({
      apiKey: SENTINEL,
      model: 'gemini-3.6-flash',
      fetch,
    });
    await expect(
      provider.generate(PROMPT, new AbortController().signal),
    ).rejects.toMatchObject({ code: 'empty' });
  });

  it('reports aborted when the signal was aborted', async () => {
    const controller = new AbortController();
    const provider = createGeminiProvider({
      apiKey: SENTINEL,
      model: 'gemini-3.6-flash',
      fetch: ((_url: unknown, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          if (init?.signal?.aborted) reject(new Error(SENTINEL));
          init?.signal?.addEventListener('abort', () =>
            reject(new Error(SENTINEL)),
          );
        })) as typeof fetch,
    });
    const pending = provider.generate(PROMPT, controller.signal);
    controller.abort();
    const caught = await pending.catch((e: unknown) => e);
    expect(caught).toBeInstanceOf(ProviderError);
    expect((caught as ProviderError).code).toBe('aborted');
    expect(propertiesText(caught)).not.toContain(SENTINEL);
  });
});
