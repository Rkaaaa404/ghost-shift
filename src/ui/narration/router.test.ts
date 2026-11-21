import { afterEach, describe, expect, it, vi } from 'vitest';
import { CASE_1_ENGINE, narrate } from '../../engine';
import type { NarrateRequest } from '../../engine';
import { LIVE_TIMEOUT_MS, PROBE_TIMEOUT_MS } from '../constants';
import {
  applyActions,
  caseDataFor,
  readyState,
} from '../test-support/arbitraries';
import { createFakeFetch } from '../test-support/fake-fetch';
import type { FakeFetch, FetchScript } from '../test-support/fake-fetch';
import { buildNarrateBody } from './request-body';
import { probeEndpoint, routeQuestion } from './router';
import type { RouterDeps } from './router';

const data = caseDataFor();

function deps(fetchFn: FakeFetch): RouterDeps {
  return {
    fetch: fetchFn,
    ledger: data.ledger,
    index: data.index,
    cache: data.cache,
    probeTimeoutMs: PROBE_TIMEOUT_MS,
    liveTimeoutMs: LIVE_TIMEOUT_MS,
  };
}

const state = applyActions(
  readyState(data, { cursor: 380, maxVisited: 380, selectedWitness: 'belt' }),
  { type: 'pin', id: 'EV-SPD-015620' },
);
const body = buildNarrateBody(state, data, { intent: 'observe' });
const req: NarrateRequest = {
  caseId: 'case-1',
  witness: 'belt',
  cursor: 380,
  pins: body.pins,
  question: { intent: 'observe' },
  verdict: null,
};

async function local() {
  const r = await narrate(req, {
    ledger: data.ledger,
    config: CASE_1_ENGINE,
    cache: data.cache,
  });
  if (!r.ok) throw new Error('setup');
  return r.value;
}

function route(fetchFn: FakeFetch, offline = false, signal?: AbortSignal) {
  return routeQuestion(
    { req, body, offline, signal: signal ?? new AbortController().signal },
    deps(fetchFn),
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe('probeEndpoint (11.3, 11.13)', () => {
  it('is available only for 405 with a JSON content type', async () => {
    const f = createFakeFetch({
      kind: 'reply',
      status: 405,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: { error: 'Method not allowed' },
    });
    expect(await probeEndpoint(deps(f))).toBe(true);
    expect(f.calls[0]?.method).toBe('GET');
    expect(f.calls[0]?.url).toBe('/api/narrate');
  });

  it.each<[string, FetchScript]>([
    [
      '200 HTML (Vite fallback)',
      {
        kind: 'reply',
        status: 200,
        headers: { 'Content-Type': 'text/html' },
        body: '<!doctype html><html></html>',
      },
    ],
    ['404', { kind: 'reply', status: 404, body: { error: 'nope' } }],
    [
      '405 HTML',
      {
        kind: 'reply',
        status: 405,
        headers: { 'Content-Type': 'text/html' },
        body: '<p>405</p>',
      },
    ],
    ['a throw', { kind: 'throw' }],
  ])('is unavailable for %s', async (_, script) => {
    expect(await probeEndpoint(deps(createFakeFetch(script)))).toBe(false);
  });

  it('is unavailable after the probe timeout, even if fetch ignores the abort', async () => {
    vi.useFakeTimers();
    for (const kind of ['hang', 'hang-deaf'] as const) {
      const f = createFakeFetch({ kind });
      const p = probeEndpoint(deps(f));
      await vi.advanceTimersByTimeAsync(PROBE_TIMEOUT_MS);
      expect(await p).toBe(false);
      expect(f.calls[0]?.signal?.aborted).toBe(true);
    }
  });
});

describe('routeQuestion (11.1 to 11.8)', () => {
  it('offline makes no fetch call and returns Local_Narrate', async () => {
    const f = createFakeFetch({ kind: 'throw' });
    const result = await route(f, true);
    expect(f.calls).toHaveLength(0);
    expect(result).toEqual({ body: await local(), live: 'skipped' });
  });

  it('online POSTs the body as JSON and shows an accepted reply', async () => {
    const expected = await local();
    if (expected.kind !== 'testimony') throw new Error('kind');
    const f = createFakeFetch({
      kind: 'reply',
      status: 200,
      body: { ...expected, source: 'live' },
    });
    const result = await route(f);
    expect(result).toEqual({
      body: { ...expected, source: 'live' },
      live: 'ok',
    });
    const call = f.calls[0];
    expect(call?.method).toBe('POST');
    expect(call?.url).toBe('/api/narrate');
    expect(call?.headers['content-type']).toBe('application/json');
    expect(JSON.parse(call?.body ?? 'null')).toEqual(body);
  });

  it.each<[string, FetchScript]>([
    ['a network error', { kind: 'throw' }],
    ['a 500', { kind: 'reply', status: 500, body: { error: 'x' } }],
    ['a 400', { kind: 'reply', status: 400, body: { error: 'Bad request' } }],
    [
      'a non-JSON body',
      {
        kind: 'reply',
        status: 200,
        headers: { 'Content-Type': 'text/html' },
        body: '<html>',
      },
    ],
    [
      'a rejected reply',
      {
        kind: 'reply',
        status: 200,
        body: {
          kind: 'testimony',
          witness: 'belt',
          cursor: 380,
          claims: [{ text: 'Later.', evidence_ids: ['EV-SPD-020000'] }],
          unsupported: false,
          source: 'live',
        },
      },
    ],
  ])('falls back to the exact Local_Narrate result on %s', async (_, s) => {
    const result = await route(createFakeFetch(s));
    expect(result).toEqual({ body: await local(), live: 'failed' });
  });

  it('aborts the live request at the timeout and falls back', async () => {
    vi.useFakeTimers();
    for (const kind of ['hang', 'hang-deaf'] as const) {
      const f = createFakeFetch({ kind });
      const p = route(f);
      await vi.advanceTimersByTimeAsync(LIVE_TIMEOUT_MS - 1);
      expect(f.calls[0]?.signal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(f.calls[0]?.signal?.aborted).toBe(true);
      vi.useRealTimers();
      expect(await p).toEqual({ body: await local(), live: 'failed' });
      vi.useFakeTimers();
    }
  });

  it('reports an external abort as aborted', async () => {
    const controller = new AbortController();
    const f = createFakeFetch({ kind: 'hang' });
    const p = route(f, false, controller.signal);
    controller.abort();
    const result = await p;
    expect(result.live).toBe('aborted');
    expect(f.calls[0]?.signal?.aborted).toBe(true);
  });

  it('returns no-answer for a Local_Narrate input error', async () => {
    const f = createFakeFetch({ kind: 'throw' });
    const result = await routeQuestion(
      {
        req: { ...req, pins: ['EV-SPD-020000'] },
        body,
        offline: true,
        signal: new AbortController().signal,
      },
      deps(f),
    );
    expect(result).toEqual({ body: { kind: 'no-answer' }, live: 'skipped' });
  });
});

describe('buildNarrateBody (11.2, 9.12)', () => {
  it('has exactly the listed keys without an Effective_Verdict', () => {
    expect(Object.keys(body).sort()).toEqual(
      ['caseId', 'cursor', 'pins', 'question', 'witness'].sort(),
    );
    expect(body).toEqual({
      caseId: 'case-1',
      witness: 'belt',
      cursor: 380,
      pins: ['EV-SPD-015620'],
      question: { intent: 'observe' },
    });
  });

  it('adds the accusation only while the verdict is effective', () => {
    const accused = applyActions(
      state,
      { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
      { type: 'accused' },
    );
    const withVerdict = buildNarrateBody(accused, data, { text: 'hi' });
    expect(Object.keys(withVerdict).sort()).toEqual(
      ['accusation', 'caseId', 'cursor', 'pins', 'question', 'witness'].sort(),
    );
    expect(withVerdict.accusation).toEqual({
      hypothesis: 'H3-jam',
      pins: ['EV-SPD-015620'],
      cursor: 380,
    });
    const earlier = applyActions(accused, { type: 'cursorSet', t: 370 });
    const hidden = buildNarrateBody(earlier, data, { intent: 'observe' });
    expect('accusation' in hidden).toBe(false);
    expect(hidden.pins).toEqual([]);
  });
});
