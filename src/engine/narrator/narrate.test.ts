import { describe, expect, it, vi } from 'vitest';
import { CASE_1_ENGINE } from '../case-1';
import { defaultLedger } from '../test-support/ledgers';
import { parseTestimonyCache } from './cache';
import type { TestimonyCache } from './cache';
import { narrate } from './narrate';
import { createFakeProvider } from './providers/fake';
import type { AttemptRecord, NarrateDeps, NarrateRequest } from './types';

vi.setConfig({ testTimeout: 300_000 });

const ledger = defaultLedger();
const REJECTED =
  '{"claims":[{"text":"I saw something.","evidence_ids":[]}],"unsupported":false}';

function makeCache(
  entries: {
    witness: string;
    bucketStart: number;
    intent: string;
    id: string;
  }[],
): TestimonyCache {
  const parsed = parseTestimonyCache({
    schemaVersion: 1,
    caseId: 'case-1',
    seed: CASE_1_ENGINE.defaultSeed,
    ledgerDigest: 'a'.repeat(64),
    promptVersion: 'narrator-v1',
    model: 'fake',
    entries: entries.map((e) => ({
      witness: e.witness,
      bucketStart: e.bucketStart,
      intent: e.intent,
      response: {
        claims: [
          {
            text: `At 01:56:10 I recorded: ${ledger.byId(e.id)?.summary ?? 'x'}.`,
            evidence_ids: [e.id],
          },
        ],
        unsupported: false,
      },
    })),
  });
  if (!parsed.ok) throw new Error(parsed.error.message);
  return parsed.value;
}

const req = (over: Partial<NarrateRequest> = {}): NarrateRequest => ({
  caseId: 'case-1',
  witness: 'belt',
  cursor: 380,
  pins: [],
  question: { intent: 'timeline' },
  verdict: null,
  ...over,
});

const deps = (over: Partial<NarrateDeps> = {}): NarrateDeps => ({
  ledger,
  config: CASE_1_ENGINE,
  cache: null,
  ...over,
});

async function run(r: NarrateRequest, d: NarrateDeps) {
  const out = await narrate(r, d);
  if (!out.ok) throw new Error(out.error.message);
  return out.value;
}

describe('narrate()', () => {
  it('The Night Watch at 300 is silent and no provider call happens', async () => {
    const fake = createFakeProvider();
    const n = await run(
      req({ witness: 'night-watch', cursor: 300 }),
      deps({ provider: fake, acquireLiveCall: () => true }),
    );
    expect(n.kind).toBe('silent');
    expect(fake.inputs).toHaveLength(0);
  });

  it('returns input errors', async () => {
    const out = await narrate(req({ cursor: 901 }), deps());
    expect(out.ok).toBe(false);
  });

  it('serves a valid cache hit without calling the provider', async () => {
    const cache = makeCache([
      {
        witness: 'belt',
        bucketStart: 380,
        intent: 'timeline',
        id: 'EV-SPD-015610',
      },
    ]);
    const fake = createFakeProvider();
    const n = await run(
      req(),
      deps({ cache, provider: fake, acquireLiveCall: () => true }),
    );
    expect(n.kind === 'testimony' && n.source).toBe('cache');
    expect(fake.inputs).toHaveLength(0);
  });

  it('falls through a cache entry that fails re-validation', async () => {
    const cache = makeCache([
      {
        witness: 'belt',
        bucketStart: 380,
        intent: 'timeline',
        id: 'EV-SPD-015700',
      },
    ]);
    const n = await run(req(), deps({ cache }));
    expect(n.kind === 'testimony' && n.source).toBe('template');
  });

  it('uses the provider when there is no cache match', async () => {
    const fake = createFakeProvider();
    const seen: AttemptRecord[] = [];
    const n = await run(
      req(),
      deps({
        provider: fake,
        acquireLiveCall: () => true,
        observer: (r) => seen.push(r),
      }),
    );
    expect(n.kind === 'testimony' && n.source).toBe('live');
    expect(seen.map((s) => s.outcome)).toEqual(['accepted']);
  });

  it('regenerates once with previousRejection', async () => {
    const fake = createFakeProvider({
      script: [{ kind: 'raw', text: REJECTED }],
    });
    const n = await run(
      req(),
      deps({ provider: fake, acquireLiveCall: () => true }),
    );
    expect(n.kind === 'testimony' && n.source).toBe('live');
    expect(fake.inputs).toHaveLength(2);
    expect(fake.inputs[0]?.previousRejection).toBeUndefined();
    expect(fake.inputs[1]?.previousRejection).toEqual([1]);
  });

  it('falls to the default-intent cache, then the template, after two rejections', async () => {
    const script = [
      { kind: 'raw', text: REJECTED },
      { kind: 'raw', text: REJECTED },
    ] as const;
    const cache = makeCache([
      {
        witness: 'belt',
        bucketStart: 380,
        intent: 'observe',
        id: 'EV-SPD-015610',
      },
    ]);
    const withCache = await run(
      req({ question: { intent: 'cause' } }),
      deps({
        cache,
        provider: createFakeProvider({ script }),
        acquireLiveCall: () => true,
      }),
    );
    expect(withCache.kind === 'testimony' && withCache.source).toBe('cache');
    expect(withCache.kind === 'testimony' && withCache.unsupported).toBe(true);
    const without = await run(
      req(),
      deps({
        provider: createFakeProvider({ script }),
        acquireLiveCall: () => true,
      }),
    );
    expect(without.kind === 'testimony' && without.source).toBe('template');
  });

  it('skips the provider when no live call is granted', async () => {
    const fake = createFakeProvider();
    const n = await run(
      req(),
      deps({ provider: fake, acquireLiveCall: () => false }),
    );
    expect(n.kind === 'testimony' && n.source).toBe('template');
    expect(fake.inputs).toHaveLength(0);
    const defaulted = await run(req(), deps({ provider: fake }));
    expect(defaulted.kind === 'testimony' && defaulted.source).toBe('template');
    expect(fake.inputs).toHaveLength(0);
  });

  it('ends a hanging provider at the timeout', async () => {
    const fake = createFakeProvider({
      script: [{ kind: 'hang' }, { kind: 'throw' }],
    });
    const seen: AttemptRecord[] = [];
    const n = await run(
      req(),
      deps({
        provider: fake,
        acquireLiveCall: () => true,
        attemptTimeoutMs: 20,
        observer: (r) => seen.push(r),
      }),
    );
    expect(n.kind === 'testimony' && n.source).toBe('template');
    expect(seen.map((s) => s.outcome)).toEqual(['timeout', 'error']);
  });

  it('works with an empty cache and with no cache', async () => {
    const empty = makeCache([]);
    for (const cache of [empty, null]) {
      const n = await run(req(), deps({ cache }));
      expect(n.kind === 'testimony' && n.source).toBe('template');
    }
  });
});
