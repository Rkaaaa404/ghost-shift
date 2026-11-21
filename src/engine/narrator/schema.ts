import { err, ok } from '../result';
import type { Result } from '../result';
import type { ValidationFailure } from './validation-types';

export type { ValidationCheck, ValidationFailure } from './validation-types';

export interface Claim {
  text: string;
  evidence_ids: readonly string[];
}

export interface NarratorResponse {
  claims: readonly Claim[];
  unsupported: boolean;
}

export const MAX_CLAIMS = 4;
export const MAX_TEXT = 240;
/** Longest accepted evidence ID string (the longest real ID is 16 characters). */
export const MAX_ID_LENGTH = 40;

/** Sent to the provider. Lengths are enforced by `parseNarratorResponse`, not by the schema. */
export const NARRATOR_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    claims: {
      type: 'array',
      minItems: 1,
      maxItems: MAX_CLAIMS,
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          evidence_ids: { type: 'array', items: { type: 'string' } },
        },
        required: ['text', 'evidence_ids'],
        additionalProperties: false,
      },
    },
    unsupported: { type: 'boolean' },
  },
  required: ['claims', 'unsupported'],
  additionalProperties: false,
} as const;

const FORMAT_FAILURE: ValidationFailure = { check: 6, claimIndex: null };

function fail(): Result<NarratorResponse, ValidationFailure> {
  return err({ ...FORMAT_FAILURE });
}

function hasExactKeys(o: object, keys: readonly string[]): boolean {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((k) => own.includes(k));
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Check 6. Accepts a JSON string or an already parsed value and returns the
 * response only if it matches the schema exactly.
 */
export function parseNarratorResponse(
  raw: unknown,
): Result<NarratorResponse, ValidationFailure> {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return fail();
    }
  }
  if (
    !isPlainObject(value) ||
    !hasExactKeys(value, ['claims', 'unsupported'])
  ) {
    return fail();
  }
  const { claims, unsupported } = value;
  if (typeof unsupported !== 'boolean') return fail();
  if (
    !Array.isArray(claims) ||
    claims.length < 1 ||
    claims.length > MAX_CLAIMS
  ) {
    return fail();
  }
  const parsed: Claim[] = [];
  for (const c of claims as unknown[]) {
    if (!isPlainObject(c) || !hasExactKeys(c, ['text', 'evidence_ids'])) {
      return fail();
    }
    const { text, evidence_ids: ids } = c;
    if (typeof text !== 'string') return fail();
    const length = [...text].length;
    if (length < 1 || length > MAX_TEXT) return fail();
    if (
      !Array.isArray(ids) ||
      !ids.every((id) => typeof id === 'string' && id.length <= MAX_ID_LENGTH)
    ) {
      return fail();
    }
    parsed.push({ text, evidence_ids: [...(ids as string[])] });
  }
  return ok({ claims: parsed, unsupported });
}
