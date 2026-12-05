import type { Witness } from '../../sim';
import type { CaseId } from '../../sim/scenario/case-id';
import { isRegisteredCase } from '../case-registry';
import { err, ok } from '../result';
import type { Result } from '../result';
import { WITNESSES } from '../witnesses';
import { QUESTION_INTENTS } from './intents';
import type { QuestionIntent } from './intents';
import { parseNarratorResponse } from './schema';
import type { NarratorResponse } from './schema';

export interface TestimonyCacheEntry {
  witness: Witness;
  bucketStart: number;
  intent: QuestionIntent;
  response: NarratorResponse;
}

export interface TestimonyCache {
  schemaVersion: 1;
  caseId: CaseId;
  seed: number;
  ledgerDigest: string;
  promptVersion: string;
  model: string;
  entries: readonly TestimonyCacheEntry[];
  /** Exact-key index built by `parseTestimonyCache`. */
  index: ReadonlyMap<string, NarratorResponse>;
}

export interface CacheParseError {
  kind: 'cache-parse-error';
  message: string;
}

export function cacheKey(
  witness: Witness,
  bucketStart: number,
  intent: QuestionIntent,
): string {
  return `${witness}|${bucketStart}|${intent}`;
}

function bad(message: string): { ok: false; error: CacheParseError } {
  return err({ kind: 'cache-parse-error', message });
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function hasExactKeys(o: object, keys: readonly string[]): boolean {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((k) => own.includes(k));
}

/** Validates every field, the sort order and key uniqueness. Accepts a JSON string or a parsed value. */
export function parseTestimonyCache(
  json: unknown,
): Result<TestimonyCache, CacheParseError> {
  let value: unknown = json;
  if (typeof json === 'string') {
    try {
      value = JSON.parse(json);
    } catch {
      return bad('Cache is not valid JSON.');
    }
  }
  if (
    !isObject(value) ||
    !hasExactKeys(value, [
      'schemaVersion',
      'caseId',
      'seed',
      'ledgerDigest',
      'promptVersion',
      'model',
      'entries',
    ])
  ) {
    return bad('Cache has the wrong shape.');
  }
  if (value.schemaVersion !== 1) return bad('Unsupported schemaVersion.');
  if (!isRegisteredCase(value.caseId)) return bad('Unknown case.');
  const { seed, ledgerDigest, promptVersion, model, entries } = value;
  if (typeof seed !== 'number' || !Number.isInteger(seed)) {
    return bad('Bad seed.');
  }
  if (
    typeof ledgerDigest !== 'string' ||
    !/^[0-9a-f]{64}$/.test(ledgerDigest)
  ) {
    return bad('Bad ledgerDigest.');
  }
  if (typeof promptVersion !== 'string' || promptVersion === '') {
    return bad('Bad promptVersion.');
  }
  if (typeof model !== 'string' || model === '') return bad('Bad model.');
  if (!Array.isArray(entries)) return bad('Entries must be an array.');

  const parsed: TestimonyCacheEntry[] = [];
  const index = new Map<string, NarratorResponse>();
  let previous: [number, number, number] | null = null;
  for (const raw of entries as unknown[]) {
    if (
      !isObject(raw) ||
      !hasExactKeys(raw, ['witness', 'bucketStart', 'intent', 'response'])
    ) {
      return bad('Entry has the wrong shape.');
    }
    const wi = WITNESSES.findIndex((w) => w === raw.witness);
    const ii = QUESTION_INTENTS.findIndex((i) => i === raw.intent);
    const bucketStart = raw.bucketStart;
    if (wi < 0) return bad('Entry has an unknown witness.');
    if (ii < 0) return bad('Entry has an unknown intent.');
    if (typeof bucketStart !== 'number' || !Number.isInteger(bucketStart)) {
      return bad('Entry has a bad bucketStart.');
    }
    const response = parseNarratorResponse(raw.response);
    if (!response.ok) return bad('Entry response does not match the schema.');
    const position: [number, number, number] = [wi, bucketStart, ii];
    if (previous !== null) {
      for (let k = 0; k < 3; k++) {
        const a = previous[k] as number;
        const b = position[k] as number;
        if (a < b) break;
        if (a > b) return bad('Entries are not sorted.');
        if (k === 2) return bad('Duplicate entry key.');
      }
    }
    previous = position;
    const witness = WITNESSES[wi] as Witness;
    const intent = QUESTION_INTENTS[ii] as QuestionIntent;
    parsed.push({ witness, bucketStart, intent, response: response.value });
    index.set(cacheKey(witness, bucketStart, intent), response.value);
  }
  return ok({
    schemaVersion: 1,
    caseId: value.caseId,
    seed,
    ledgerDigest,
    promptVersion,
    model,
    entries: parsed,
    index,
  });
}

/** Exact-key lookup. */
export function lookup(
  cache: TestimonyCache,
  witness: Witness,
  bucketStart: number,
  intent: QuestionIntent,
): NarratorResponse | undefined {
  return cache.index.get(cacheKey(witness, bucketStart, intent));
}
