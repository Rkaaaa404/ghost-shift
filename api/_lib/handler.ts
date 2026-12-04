import {
  check,
  getEngineCase,
  narrate,
  parseTestimonyCache,
} from '../../src/engine';
import type {
  AttemptRecord,
  NarrateRequest,
  Narration,
  NarratorProvider,
  TestimonyCache,
  ValidationCheck,
  VerdictContext,
} from '../../src/engine';
import type { CaseId } from '../../src/sim';
import { COMMITTED_CACHES } from './committed-caches';
import { readServerConfig } from './config';
import type { Env, ServerConfig } from './config';
import { createGeminiProvider } from './gemini-provider';
import { getLedger } from './ledger-memo';
import { logLine } from './log';
import type { LogRecord, NarrateOutcome } from './log';
import { createMemoryStore, createRateLimiter } from './rate-limiter';
import type { CounterStore } from './rate-limiter';
import { parseNarrateBody } from './request';
import type { HttpReject, ParsedNarrateBody } from './request';

/** Per-instance state: the counters and the lazily created provider. */
export interface InstanceState {
  store: CounterStore;
  provider: NarratorProvider | null | undefined;
}

export function createInstanceState(): InstanceState {
  return { store: createMemoryStore(), provider: undefined };
}

const defaultState = createInstanceState();

type NarrateRecord = Extract<LogRecord, { evt: 'narrate' }>;

export interface HandlerContext {
  clientId?: string;
  env: Env;
  now?: () => number;
  /** Receives one JSON line per record. Defaults to `console.log`. */
  log?: (line: string) => void;
  /** Overrides how the provider is built from the config and key. */
  providerFactory?: (
    cfg: ServerConfig,
    apiKey: string,
  ) => NarratorProvider | null;
  state?: InstanceState;
  /** Overrides the committed testimony cache. */
  cache?: TestimonyCache | null;
}

const committedCaches = new Map<CaseId, TestimonyCache | null>();

function loadCommittedCache(caseId: CaseId): TestimonyCache | null {
  let cache = committedCaches.get(caseId);
  if (cache === undefined) {
    const json = COMMITTED_CACHES[caseId];
    const parsed = json === undefined ? null : parseTestimonyCache(json);
    cache = parsed !== null && parsed.ok ? parsed.value : null;
    committedCaches.set(caseId, cache);
  }
  return cache;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
} as const;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

/** Copies only the Narration fields the client may see. */
export function toNarrationBody(n: Narration): Record<string, unknown> {
  if (n.kind === 'silent') {
    return { kind: n.kind, witness: n.witness, cursor: n.cursor };
  }
  return {
    kind: n.kind,
    witness: n.witness,
    cursor: n.cursor,
    claims: n.claims.map((c) => ({
      text: c.text,
      evidence_ids: [...c.evidence_ids],
    })),
    unsupported: n.unsupported,
    source: n.source,
  };
}

function resolveProvider(
  state: InstanceState,
  cfg: ServerConfig,
  apiKey: string | undefined,
  factory: HandlerContext['providerFactory'],
  emit: (r: LogRecord) => void,
): NarratorProvider | null {
  if (state.provider !== undefined) return state.provider;
  if (!cfg.live) return null;
  let provider: NarratorProvider | null = null;
  if (apiKey) {
    try {
      provider =
        factory?.(cfg, apiKey) ??
        (factory === undefined
          ? createGeminiProvider({
              apiKey,
              model: cfg.model,
            })
          : null);
    } catch {
      provider = null;
    }
  }
  if (provider === null) emit({ evt: 'provider-unconfigured' });
  state.provider = provider;
  return provider;
}

function checkNumbers(records: readonly AttemptRecord[]): ValidationCheck[] {
  const set = new Set<ValidationCheck>();
  for (const r of records) for (const f of r.failures) set.add(f.check);
  return [...set].sort((a, b) => a - b);
}

function pickOutcome(args: {
  narration: Narration;
  live: boolean;
  hasProvider: boolean;
  limitHit: boolean;
  records: readonly AttemptRecord[];
}): NarrateOutcome {
  const { narration, live, hasProvider, limitHit, records } = args;
  if (narration.kind === 'silent') return 'silent';
  if (narration.source === 'live') return 'live';
  const last = records[records.length - 1];
  if (last !== undefined) {
    if (last.outcome === 'rejected') return 'live-rejected';
    if (last.outcome === 'timeout') return 'live-timeout';
    return 'live-error';
  }
  if (limitHit) return 'limit';
  if (narration.source === 'cache') return 'cache';
  if (!live) return 'live-off';
  if (!hasProvider) return 'no-provider';
  return 'template';
}

/** Steps 1 to 8 of the design. Never throws; never returns a stack trace. */
export async function handleNarrate(
  request: Request,
  ctx: HandlerContext,
): Promise<Response> {
  const now = ctx.now ?? ((): number => Date.now());
  const started = now();
  const sink = ctx.log ?? ((line: string): void => console.log(line));
  const emit = (r: LogRecord): void => logLine(r, sink);
  const finish = (
    status: 200 | 400 | 405 | 413,
    record: Partial<Omit<NarrateRecord, 'evt' | 'status'>>,
  ): void =>
    emit({
      evt: 'narrate',
      status,
      outcome: 'bad-request',
      attempts: 0,
      failedChecks: [],
      latencyMs: Math.max(0, now() - started),
      ...record,
    });
  const reject = (r: HttpReject): Response => {
    finish(r.status, {});
    return jsonResponse(r.status, { error: r.message });
  };

  let parsed: ParsedNarrateBody;
  try {
    const result = await parseNarrateBody(request);
    if (!result.ok) return reject(result.error);
    parsed = result.value;
  } catch {
    return reject({ status: 400, message: 'Bad request' });
  }

  const cfg = readServerConfig(ctx.env, emit);
  const state = ctx.state ?? defaultState;
  const cache =
    ctx.cache !== undefined ? ctx.cache : loadCommittedCache(parsed.caseId);
  const { config } = getEngineCase(parsed.caseId);

  try {
    const ledger = getLedger(parsed.caseId);

    let verdict: VerdictContext | null = null;
    if (
      parsed.accusation !== undefined &&
      parsed.accusation.cursor <= parsed.cursor
    ) {
      const checked = check(parsed.caseId, ledger, parsed.accusation);
      if (!checked.ok) return reject({ status: 400, message: 'Bad request' });
      verdict = {
        hypothesis: checked.value.hypothesis,
        verdict: checked.value.verdict,
        accusationCursor: parsed.accusation.cursor,
      };
    }

    const provider = resolveProvider(
      state,
      cfg,
      ctx.env.GEMINI_API_KEY,
      ctx.providerFactory,
      emit,
    );
    const limiter = createRateLimiter(state.store, cfg, now);
    const liveOn = cfg.live;
    let attempts = 0;
    let limitHit = false;
    const records: AttemptRecord[] = [];
    const acquireLiveCall = (): boolean => {
      const granted =
        liveOn && provider !== null && limiter.acquire(ctx.clientId);
      if (granted) attempts += 1;
      else limitHit = true;
      return granted;
    };

    const req: NarrateRequest = {
      caseId: parsed.caseId,
      witness: parsed.witness,
      cursor: parsed.cursor,
      pins: parsed.pins,
      question: parsed.question,
      verdict,
    };
    const result = await narrate(req, {
      ledger,
      config,
      cache,
      ...(liveOn && provider !== null ? { provider } : {}),
      acquireLiveCall,
      attemptTimeoutMs: cfg.attemptTimeoutMs,
      observer: (r) => records.push(r),
    });
    if (!result.ok) return reject({ status: 400, message: 'Bad request' });

    const narration = result.value;
    finish(200, {
      source: narration.kind === 'silent' ? 'silent' : narration.source,
      outcome: pickOutcome({
        narration,
        live: liveOn,
        hasProvider: provider !== null,
        limitHit,
        records,
      }),
      attempts: Math.min(attempts, 2) as 0 | 1 | 2,
      failedChecks: checkNumbers(records),
    });
    return jsonResponse(200, toNarrationBody(narration));
  } catch {
    // Unexpected failure: serve the offline tiers for a valid request.
    try {
      const fallback = await narrate(
        {
          caseId: parsed.caseId,
          witness: parsed.witness,
          cursor: parsed.cursor,
          pins: parsed.pins,
          question: parsed.question,
          verdict: null,
        },
        {
          ledger: getLedger(parsed.caseId),
          config,
          cache: null,
        },
      );
      if (fallback.ok) {
        finish(200, {
          source:
            fallback.value.kind === 'silent' ? 'silent' : fallback.value.source,
          outcome: fallback.value.kind === 'silent' ? 'silent' : 'template',
        });
        return jsonResponse(200, toNarrationBody(fallback.value));
      }
    } catch {
      // fall through to the generic 400
    }
    return reject({ status: 400, message: 'Bad request' });
  }
}
