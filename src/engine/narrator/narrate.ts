import type { Witness } from '../../sim';
import { err, ok } from '../result';
import type { Result } from '../result';
import { bucketFor } from './buckets';
import { lookup } from './cache';
import { buildNarratorInput } from './input-builder';
import { CAUSE_SEEKING, DEFAULT_INTENT } from './intents';
import { CURRENT_PROMPT_VERSION, renderPrompt } from './prompts';
import type { NarratorResponse } from './schema';
import { templateTestimony } from './template';
import type {
  AttemptRecord,
  NarrateDeps,
  NarrateInputError,
  NarrateRequest,
  Narration,
  NarrationSource,
} from './types';
import { effectiveVerdict } from './types';
import { validateResponse } from './validator';
import type { ValidationCheck, ValidationContext } from './validator';

/** Upper bound on a rendered prompt; the live tier is skipped above it. */
export const MAX_PROMPT_CHARS = 15_000;
export const DEFAULT_ATTEMPT_TIMEOUT_MS = 4000;

type AttemptResult =
  { kind: 'raw'; raw: string } | { kind: 'error' } | { kind: 'timeout' };

/** One provider call that always ends: an abort plus a race covers providers that ignore the signal. */
async function callProvider(
  deps: NarrateDeps,
  prompt: ReturnType<typeof renderPrompt>,
): Promise<AttemptResult> {
  const provider = deps.provider;
  if (provider === undefined) return { kind: 'error' };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<AttemptResult>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({ kind: 'timeout' });
    }, deps.attemptTimeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS);
  });
  const call = (async (): Promise<AttemptResult> => {
    try {
      return {
        kind: 'raw',
        raw: await provider.generate(prompt, controller.signal),
      };
    } catch {
      return { kind: 'error' };
    }
  })();
  try {
    return await Promise.race([call, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function testimony(
  witness: Witness,
  cursor: number,
  response: NarratorResponse,
  source: NarrationSource,
): Narration {
  return {
    kind: 'testimony',
    witness,
    cursor,
    claims: response.claims,
    unsupported: response.unsupported,
    source,
  };
}

/**
 * Tiered narration: cache, live model, default-intent cache, template.
 * Provider errors, timeouts and rejected output are never returned.
 */
export async function narrate(
  req: NarrateRequest,
  deps: NarrateDeps,
): Promise<Result<Narration, NarrateInputError>> {
  const built = buildNarratorInput(
    deps.ledger,
    deps.config,
    req,
    CURRENT_PROMPT_VERSION,
  );
  if (!built.ok) return err(built.error);
  const input = built.value;
  const { witness, cursor } = req;

  if (input.evidence.length === 0) {
    return ok({ kind: 'silent', witness, cursor });
  }

  const effective = effectiveVerdict(req);
  const supported = effective?.verdict === 'supported';
  const pinIds = [...new Set(req.pins)];
  const ctx: ValidationContext = {
    ledger: deps.ledger,
    cursor,
    witness,
    pins: new Set(pinIds),
    supportedState: supported,
  };
  // A cache for another case is no cache.
  const cache =
    deps.cache !== null && deps.cache.caseId === deps.config.caseId
      ? deps.cache
      : null;
  const bucket = bucketFor(deps.config.bucketStarts, cursor);
  const intent = input.intent;

  // A. Exact cache match, re-validated.
  if (cache !== null) {
    const hit = lookup(cache, witness, bucket, intent);
    if (hit !== undefined) {
      const v = validateResponse(hit, ctx);
      if (v.ok) return ok(testimony(witness, cursor, v.response, 'cache'));
    }
  }

  // B. Live model, at most two attempts.
  if (deps.provider !== undefined) {
    const acquire = deps.acquireLiveCall ?? ((): boolean => false);
    let previous: readonly ValidationCheck[] | undefined;
    for (const attempt of [1, 2] as const) {
      const prompt = renderPrompt(
        previous === undefined
          ? input
          : { ...input, previousRejection: previous },
      );
      if (prompt.system.length + prompt.user.length > MAX_PROMPT_CHARS) break;
      if (!acquire()) break;
      const result = await callProvider(deps, prompt);
      const record = (
        outcome: AttemptRecord['outcome'],
        failures: AttemptRecord['failures'],
        raw: string | null,
      ): void => deps.observer?.({ attempt, outcome, failures, raw });
      if (result.kind !== 'raw') {
        record(result.kind, [], null);
        continue;
      }
      const v = validateResponse(result.raw, ctx);
      if (v.ok) {
        record('accepted', [], result.raw);
        return ok(testimony(witness, cursor, v.response, 'live'));
      }
      record('rejected', v.failures, result.raw);
      previous = [...new Set(v.failures.map((f) => f.check))].sort(
        (a, b) => a - b,
      );
    }
  }

  // C. The witness's default-intent cache entry.
  if (cache !== null && intent !== DEFAULT_INTENT) {
    const fallback = lookup(cache, witness, bucket, DEFAULT_INTENT);
    if (fallback !== undefined) {
      const v = validateResponse(fallback, ctx);
      if (v.ok) {
        const raised =
          intent === 'other' || (CAUSE_SEEKING.has(intent) && !supported);
        return ok(
          testimony(
            witness,
            cursor,
            { ...v.response, unsupported: v.response.unsupported || raised },
            'cache',
          ),
        );
      }
    }
  }

  // D. Template.
  return ok(
    testimony(
      witness,
      cursor,
      templateTestimony(
        deps.ledger,
        deps.config,
        witness,
        cursor,
        pinIds,
        intent,
        supported,
      ),
      'template',
    ),
  );
}
