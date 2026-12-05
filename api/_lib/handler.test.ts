import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeProvider } from '../../src/engine';
import type {
  FakeProvider,
  FakeStep,
  NarratorProvider,
  TestimonyCache,
} from '../../src/engine';
import { createGeminiProvider } from './gemini-provider';
import { createInstanceState, handleNarrate } from './handler';
import type { HandlerContext } from './handler';

// The real environment must never influence these tests: every env is injected.
beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubEnv('GOOGLE_API_KEY', '');
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const SENTINEL = 'AIza' + 'S'.repeat(35);
const CAUSAL = 'The belt slowed because it was held.';
const CAUSAL_RAW = JSON.stringify({
  claims: [{ text: CAUSAL, evidence_ids: ['EV-SPD-015611'] }],
  unsupported: false,
});
const NARRATION_KEYS = [
  'claims',
  'cursor',
  'kind',
  'source',
  'unsupported',
  'witness',
];
const LIVE_ENV = { NARRATE_LIVE: 'on', GEMINI_API_KEY: SENTINEL };
const ACCUSATION = {
  hypothesis: 'H3-jam',
  pins: ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'],
  cursor: 380,
};

function post(body: unknown): Request {
  return new Request('http://localhost/api/narrate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function bodyAt(cursor: number, extra: Record<string, unknown> = {}) {
  const pins =
    cursor >= 380
      ? ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1']
      : ['EV-SPD-015610', 'EV-SPD-015611'];
  return {
    caseId: 'case-1',
    witness: 'belt',
    cursor,
    pins,
    question: { intent: 'observe' },
    ...extra,
  };
}

interface Harness {
  fake: FakeProvider;
  logs: string[];
  ctx: HandlerContext;
}

function harness(
  script: FakeStep[],
  env: Record<string, string | undefined> = LIVE_ENV,
): Harness {
  const fake = createFakeProvider({ script });
  const logs: string[] = [];
  const ctx: HandlerContext = {
    env,
    log: (line) => logs.push(line),
    state: createInstanceState(),
    providerFactory: (): NarratorProvider => fake,
    cache: null,
    clientId: 'test-client',
  };
  return { fake, logs, ctx };
}

async function run(h: Harness, body: unknown) {
  const res = await handleNarrate(post(body), h.ctx);
  const text = await res.text();
  return { res, text, json: JSON.parse(text) as Record<string, unknown> };
}

function narrateLog(h: Harness): Record<string, unknown> {
  const lines = h.logs
    .map((l) => JSON.parse(l) as Record<string, unknown>)
    .filter((l) => l.evt === 'narrate');
  expect(lines).toHaveLength(1);
  return lines[0]!;
}

describe('requirement 8.15: accusation cursor versus request cursor', () => {
  it('ignores the accusation at 375: no verdict, check 5 rejects the causal claim', async () => {
    const h = harness([
      { kind: 'raw', text: CAUSAL_RAW },
      { kind: 'raw', text: CAUSAL_RAW },
    ]);
    const { res, json, text } = await run(
      h,
      bodyAt(375, { accusation: ACCUSATION }),
    );
    expect(res.status).toBe(200);
    expect(h.fake.inputs.length).toBeGreaterThan(0);
    for (const input of h.fake.inputs) expect(input.verdict).toBeNull();
    expect(JSON.stringify(json.claims)).not.toContain(CAUSAL);
    expect(json.source).toBe('template');
    expect(Object.keys(json).sort()).toEqual(NARRATION_KEYS);
    // Nothing about the accusation in the body.
    expect(text).not.toMatch(/accus|verdict|H3-jam|jam|"supported"/i);
    const log = narrateLog(h);
    expect(log.failedChecks).toEqual([5]);
    expect(log.outcome).toBe('live-rejected');
    expect(log.attempts).toBe(2);
  });

  it.each([380, 381])(
    'serves the causal claim live at %i with a supported verdict',
    async (cursor) => {
      const h = harness([{ kind: 'raw', text: CAUSAL_RAW }]);
      const { res, json } = await run(
        h,
        bodyAt(cursor, { accusation: ACCUSATION }),
      );
      expect(res.status).toBe(200);
      expect(h.fake.inputs[0]!.verdict).toEqual({
        hypothesis: 'H3-jam',
        verdict: 'supported',
      });
      expect(json.source).toBe('live');
      expect(json.claims).toEqual([
        { text: CAUSAL, evidence_ids: ['EV-SPD-015611'] },
      ]);
      const log = narrateLog(h);
      expect(log.outcome).toBe('live');
      expect(log.attempts).toBe(1);
      expect(log.failedChecks).toEqual([]);
    },
  );

  it('answers 400 for an accusation the Checker rejects', async () => {
    const h = harness([]);
    const { res } = await run(
      h,
      bodyAt(380, { accusation: { ...ACCUSATION, hypothesis: 'H9-ghost' } }),
    );
    expect(res.status).toBe(400);
    expect(h.fake.inputs).toHaveLength(0);
  });

  it('does not run the Checker when the accusation is later than the cursor', async () => {
    // An invalid hypothesis would be a 400 if the Checker ran.
    const h = harness([]);
    const { res } = await run(
      h,
      bodyAt(375, { accusation: { ...ACCUSATION, hypothesis: 'H9-ghost' } }),
    );
    expect(res.status).toBe(200);
  });
});

describe('fallbacks return a normal-looking 200', () => {
  const q = 'ZZ-UNIQUE-QUESTION-TEXT-ZZ';
  const body = {
    ...bodyAt(375),
    question: { text: q },
  };

  const cases: [string, () => Harness, string][] = [
    [
      'limit reached',
      () => harness([], { ...LIVE_ENV, NARRATE_DAILY_CAP: '0' }),
      'limit',
    ],
    [
      'provider throwing',
      () => harness([{ kind: 'throw' }, { kind: 'throw' }]),
      'live-error',
    ],
    [
      'both attempts rejected',
      () =>
        harness([
          { kind: 'raw', text: 'not json' },
          { kind: 'raw', text: '{"claims":[],"unsupported":false}' },
        ]),
      'live-rejected',
    ],
    [
      'live off',
      () => harness([], { ...LIVE_ENV, NARRATE_LIVE: 'off' }),
      'live-off',
    ],
    ['no key', () => harness([], { NARRATE_LIVE: 'on' }), 'no-provider'],
  ];

  it.each(cases)('%s', async (_name, make, outcome) => {
    const h = make();
    const { res, json, text } = await run(h, body);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(json).sort()).toEqual(NARRATION_KEYS);
    expect(['cache', 'template']).toContain(json.source);
    expect(text).not.toContain(SENTINEL);
    const log = narrateLog(h);
    expect(log.outcome).toBe(outcome);
    expect(log.source).toBe(json.source);
    expect(typeof log.latencyMs).toBe('number');
    expect(Array.isArray(log.failedChecks)).toBe(true);
    // No question text anywhere in the log or the body.
    expect(h.logs.join('\n')).not.toContain(q);
    expect(text).not.toContain(q);
  });

  it('a limited client falls back after its quota, with the same key set', async () => {
    const h = harness([], { ...LIVE_ENV, NARRATE_CLIENT_MAX: '1' });
    const first = await run(h, body);
    expect(first.json.source).toBe('live');
    const second = await run(h, body);
    expect(second.res.status).toBe(200);
    expect(Object.keys(second.json).sort()).toEqual(
      Object.keys(first.json).sort(),
    );
    expect(second.json.source).toBe('template');
    const last = JSON.parse(h.logs[h.logs.length - 1]!) as Record<
      string,
      unknown
    >;
    expect(last.outcome).toBe('limit');
  });

  it('serves the template with 200 when narrate throws unexpectedly', async () => {
    const h = harness([]);
    // Right case, no index: the cache lookup throws inside narrate().
    h.ctx.cache = { caseId: 'case-1' } as unknown as TestimonyCache;
    const { res, json, text } = await run(h, body);
    expect(res.status).toBe(200);
    expect(json.source).toBe('template');
    expect(text).not.toMatch(/\bat\s+\S+\s+\(|TypeError|stack/);
    expect(narrateLog(h).outcome).toBe('template');
  });

  it('reports a silent witness', async () => {
    const h = harness([]);
    const { res, json } = await run(h, {
      ...bodyAt(100),
      witness: 'night-watch',
      pins: [],
    });
    expect(res.status).toBe(200);
    expect(json).toEqual({
      kind: 'silent',
      witness: 'night-watch',
      cursor: 100,
    });
    expect(narrateLog(h).outcome).toBe('silent');
  });

  it('logs unconfigured providers without the key', async () => {
    const h = harness([], { NARRATE_LIVE: 'on' });
    await run(h, body);
    expect(h.logs.some((l) => l.includes('provider-unconfigured'))).toBe(true);
  });
});

describe('rejections', () => {
  it('answers 405 and 413 and 400 with generic bodies and one log line', async () => {
    const h = harness([]);
    const get = await handleNarrate(
      new Request('http://localhost/api/narrate', { method: 'GET' }),
      h.ctx,
    );
    expect(get.status).toBe(405);
    expect(await get.json()).toEqual({ error: 'Method not allowed' });

    const big = await handleNarrate(
      new Request('http://localhost/api/narrate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pad: 'x'.repeat(5000) }),
      }),
      h.ctx,
    );
    expect(big.status).toBe(413);

    const badJson = await handleNarrate(post('{oops'), h.ctx);
    expect(badJson.status).toBe(400);
    expect(await badJson.json()).toEqual({ error: 'Bad request' });

    const bad = await handleNarrate(post(bodyAt(901)), h.ctx);
    expect(bad.status).toBe(400);

    const statuses = h.logs.map(
      (l) => (JSON.parse(l) as { status: number }).status,
    );
    expect(statuses).toEqual([405, 413, 400, 400]);
    expect(h.fake.inputs).toHaveLength(0);
  });

  it('answers 400 for pins that are unknown or in the future', async () => {
    const h = harness([]);
    const future = await run(h, { ...bodyAt(375), pins: ['EV-STS-015620-B1'] });
    const unknown = await run(h, { ...bodyAt(375), pins: ['EV-SPD-999999'] });
    expect(future.res.status).toBe(400);
    expect(unknown.res.status).toBe(400);
    expect(future.text).toBe(unknown.text);
  });
});

describe('requirement 8.12: the key never appears in a response or a log line', () => {
  function echoFetch(): typeof fetch {
    return (() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ error: { code: 500, message: `key=${SENTINEL}` } }),
          { status: 500, headers: { 'content-type': 'application/json' } },
        ),
      )) as typeof fetch;
  }

  async function drive(h: Harness): Promise<string> {
    const outputs: string[] = [];
    const requests: Request[] = [
      post(bodyAt(375)),
      post(bodyAt(380, { accusation: ACCUSATION })),
      post({ ...bodyAt(375), question: { text: `why ${SENTINEL}` } }),
      post('{broken'),
      post(bodyAt(5000)),
      new Request('http://localhost/api/narrate', { method: 'GET' }),
    ];
    for (const r of requests) {
      const res = await handleNarrate(r, h.ctx);
      outputs.push(String(res.status), await res.text());
    }
    return [...outputs, ...h.logs].join('\n');
  }

  it('holds when the provider throws an Error carrying the key', async () => {
    const h = harness([]);
    const throwing: NarratorProvider = {
      id: 'gemini',
      model: 'gemini-3.6-flash',
      generate: () => Promise.reject(new Error(SENTINEL)),
    };
    h.ctx.providerFactory = () => throwing;
    const all = await drive(h);
    expect(all).not.toContain(SENTINEL);
    expect(h.logs.length).toBeGreaterThan(0);
  });

  it('holds when the real Gemini provider gets a 500 body that echoes the key', async () => {
    const h = harness([]);
    h.ctx.providerFactory = (cfg, apiKey) =>
      createGeminiProvider({
        apiKey,
        model: cfg.model,
        fetch: echoFetch(),
      });
    const all = await drive(h);
    expect(all).not.toContain(SENTINEL);
    const narrateLogs = h.logs.filter((l) => l.includes('"evt":"narrate"'));
    expect(narrateLogs.length).toBe(6);
    expect(h.logs.some((l) => l.includes('"outcome":"live-error"'))).toBe(true);
  });

  it('holds when the provider is misconfigured and when config values are invalid', async () => {
    const h = harness([], { ...LIVE_ENV, NARRATE_DAILY_CAP: SENTINEL });
    h.ctx.providerFactory = () => {
      throw new Error(SENTINEL);
    };
    const all = await drive(h);
    expect(all).not.toContain(SENTINEL);
  });
});
