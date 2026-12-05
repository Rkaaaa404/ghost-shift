import { describe, expect, it, vi } from 'vitest';
import { createFakeProvider } from '../../src/engine';
import type { NarratorProvider } from '../../src/engine';
import { createInstanceState, handleNarrate } from './handler';
import type { HandlerContext } from './handler';
import { getLedger } from './ledger-memo';

// The server holds no committed cache for any case in this file, and the
// ledger memo is a spy around the real one.
vi.mock('./committed-caches', () => ({ COMMITTED_CACHES: {} }));
vi.mock('./ledger-memo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ledger-memo')>();
  return { getLedger: vi.fn(actual.getLedger) };
});

const BODY = {
  caseId: 'case-1',
  witness: 'belt',
  cursor: 375,
  pins: ['EV-SPD-015610'],
  question: { intent: 'observe' },
};

function post(body: unknown): Request {
  return new Request('http://localhost/api/narrate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function context(env: Record<string, string>): {
  ctx: HandlerContext;
  logs: string[];
  fake: ReturnType<typeof createFakeProvider>;
} {
  const fake = createFakeProvider({ script: [] });
  const logs: string[] = [];
  const ctx: HandlerContext = {
    env,
    log: (line) => logs.push(line),
    state: createInstanceState(),
    providerFactory: (): NarratorProvider => fake,
    clientId: 'test-client',
  };
  return { ctx, logs, fake };
}

describe('the handler follows the case registry', () => {
  it('answers 400 for an unregistered case before the ledger or the provider', async () => {
    const { ctx, fake } = context({
      NARRATE_LIVE: 'on',
      GEMINI_API_KEY: 'not-a-real-key',
    });
    vi.mocked(getLedger).mockClear();
    const res = await handleNarrate(post({ ...BODY, caseId: 'case-2' }), ctx);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Bad request' });
    expect(getLedger).not.toHaveBeenCalled();
    expect(fake.inputs).toHaveLength(0);
  });

  it('serves a registered case with no committed cache from the template', async () => {
    const { ctx, logs } = context({});
    const res = await handleNarrate(post(BODY), ctx);
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.source).toBe('template');
    const record = logs
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .find((l) => l.evt === 'narrate');
    expect(record?.outcome).toBe('live-off');
  });
});
