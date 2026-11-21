import { CASE_1_ENGINE, narrate } from '../../engine';
import type { NarrateRequest, Narration, TestimonyCache } from '../../engine';
import type { EvidenceLedger } from '../../sim';
import type { LiveOutcome } from '../state/actions';
import type { TestimonyBody } from '../state/state';
import type { LedgerIndex } from '../data/ledger-index';
import { acceptLiveReply } from './accept-reply';
import type { NarrateBody } from './request-body';

const ENDPOINT = '/api/narrate';

export interface RouterDeps {
  fetch: typeof fetch;
  ledger: EvidenceLedger;
  index: Pick<LedgerIndex, 'isSilent'>;
  cache: TestimonyCache | null;
  probeTimeoutMs: number;
  liveTimeoutMs: number;
}

export interface RouteInput {
  /** Local_Narrate input: the same pins and verdict context as the body. */
  req: NarrateRequest;
  /** The Live_Endpoint request body. */
  body: NarrateBody;
  offline: boolean;
  /** Aborted when a newer question replaces this one. */
  signal: AbortSignal;
}

export interface RouteResult {
  body: TestimonyBody;
  live: LiveOutcome;
}

/**
 * Runs `work` with an abort signal that fires at the timeout or when
 * `external` aborts. The race guarantees the call ends even when a `fetch`
 * implementation ignores the signal.
 */
async function withDeadline<T>(
  timeoutMs: number,
  external: AbortSignal | undefined,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onExternal = (): void => controller.abort();
  if (external !== undefined) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', onExternal, { once: true });
  }
  const ended = new Promise<never>((_, reject) => {
    if (controller.signal.aborted) reject(new Error('aborted'));
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('timeout'));
    }, timeoutMs);
    controller.signal.addEventListener(
      'abort',
      () => reject(new Error('aborted')),
      { once: true },
    );
  });
  // The race may leave `ended` rejected after `work` wins: keep it quiet.
  ended.catch(() => undefined);
  try {
    return await Promise.race([work(controller.signal), ended]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    external?.removeEventListener('abort', onExternal);
  }
}

/**
 * Asks the Live_Endpoint whether it exists: `GET /api/narrate` answers 405 with
 * JSON when the handler is there. Vite's HTML fallback under plain `npm run
 * dev`, a 404, an error or a timeout all mean unavailable (11.3, 11.13).
 */
export async function probeEndpoint(
  deps: Pick<RouterDeps, 'fetch' | 'probeTimeoutMs'>,
): Promise<boolean> {
  try {
    return await withDeadline(
      deps.probeTimeoutMs,
      undefined,
      async (signal) => {
        const res = await deps.fetch(ENDPOINT, { method: 'GET', signal });
        const type = res.headers.get('content-type') ?? '';
        return (
          res.status === 405 &&
          type.toLowerCase().startsWith('application/json')
        );
      },
    );
  } catch {
    return false;
  }
}

async function localNarrate(
  req: NarrateRequest,
  deps: RouterDeps,
): Promise<TestimonyBody> {
  const result = await narrate(req, {
    ledger: deps.ledger,
    config: CASE_1_ENGINE,
    cache: deps.cache,
  });
  return result.ok ? result.value : { kind: 'no-answer' };
}

async function askLive(
  input: RouteInput,
  deps: RouterDeps,
): Promise<Narration | null> {
  if (input.signal.aborted) return null;
  try {
    return await withDeadline(
      deps.liveTimeoutMs,
      input.signal,
      async (signal) => {
        const res = await deps.fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input.body),
          signal,
        });
        if (res.status !== 200) return null;
        const json: unknown = await res.json();
        return acceptLiveReply(json, input.req, deps);
      },
    );
  } catch {
    return null;
  }
}

/**
 * Answers one question. Offline, it never touches the network. Online, a
 * reply that fails any clause of 11.4 falls back to Local_Narrate with the
 * same request and nothing shown to the player (11.5).
 */
export async function routeQuestion(
  input: RouteInput,
  deps: RouterDeps,
): Promise<RouteResult> {
  if (input.offline) {
    return { body: await localNarrate(input.req, deps), live: 'skipped' };
  }
  const accepted = await askLive(input, deps);
  if (accepted !== null && !input.signal.aborted) {
    return { body: accepted, live: 'ok' };
  }
  const body = await localNarrate(input.req, deps);
  return { body, live: input.signal.aborted ? 'aborted' : 'failed' };
}
