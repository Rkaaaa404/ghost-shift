import { describe, expect, it } from 'vitest';
import {
  MAX_CLAIMS,
  MAX_TEXT,
  NARRATOR_RESPONSE_JSON_SCHEMA,
  parseNarratorResponse,
} from './schema';

const valid = {
  claims: [{ text: 'I read 1200 rpm.', evidence_ids: ['EV-SPD-015609'] }],
  unsupported: false,
};
const claim = { text: 'x', evidence_ids: ['EV-SPD-015609'] };

function failsWithCheck6(raw: unknown): void {
  const r = parseNarratorResponse(raw);
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).toEqual({ check: 6, claimIndex: null });
}

describe('parseNarratorResponse', () => {
  it('accepts a valid object and a valid JSON string', () => {
    expect(parseNarratorResponse(valid)).toEqual({ ok: true, value: valid });
    expect(parseNarratorResponse(JSON.stringify(valid))).toEqual({
      ok: true,
      value: valid,
    });
  });

  it('accepts 4 claims, a 240-character text and empty evidence_ids', () => {
    const r = parseNarratorResponse({
      claims: [
        { text: 'a'.repeat(MAX_TEXT), evidence_ids: [] },
        claim,
        claim,
        claim,
      ],
      unsupported: true,
    });
    expect(r.ok).toBe(true);
  });

  it('counts code points, not UTF-16 units', () => {
    const text = '\u{1F47B}'.repeat(MAX_TEXT);
    expect(
      parseNarratorResponse({
        claims: [{ ...claim, text }],
        unsupported: false,
      }).ok,
    ).toBe(true);
    failsWithCheck6({
      claims: [{ ...claim, text: text + 'a' }],
      unsupported: false,
    });
  });

  it.each([
    ['invalid JSON', '{not json'],
    ['non-object', 42],
    ['null', null],
    ['array', []],
    ['extra top-level key', { ...valid, extra: 1 }],
    ['missing unsupported', { claims: valid.claims }],
    ['non-boolean unsupported', { ...valid, unsupported: 'no' }],
    ['0 claims', { claims: [], unsupported: false }],
    [
      '5 claims',
      { claims: Array(MAX_CLAIMS + 1).fill(claim), unsupported: false },
    ],
    ['claims not array', { claims: claim, unsupported: false }],
    [
      '241-character text',
      { claims: [{ ...claim, text: 'a'.repeat(241) }], unsupported: false },
    ],
    ['empty text', { claims: [{ ...claim, text: '' }], unsupported: false }],
    [
      'extra claim key',
      { claims: [{ ...claim, extra: 1 }], unsupported: false },
    ],
    ['missing evidence_ids', { claims: [{ text: 'x' }], unsupported: false }],
    [
      'non-string ID',
      { claims: [{ text: 'x', evidence_ids: [7] }], unsupported: false },
    ],
    [
      'ID over 40 characters',
      {
        claims: [{ text: 'x', evidence_ids: ['E'.repeat(41)] }],
        unsupported: false,
      },
    ],
    [
      'non-array evidence_ids',
      { claims: [{ text: 'x', evidence_ids: 'EV-1' }], unsupported: false },
    ],
  ])('rejects %s with check 6', (_name, raw) => {
    failsWithCheck6(raw);
  });

  it('shares the length limits with the JSON schema', () => {
    const items = NARRATOR_RESPONSE_JSON_SCHEMA.properties.claims;
    expect(items.maxItems).toBe(MAX_CLAIMS);
    expect(items.minItems).toBe(1);
    expect(MAX_CLAIMS).toBe(4);
    expect(MAX_TEXT).toBe(240);
    expect(NARRATOR_RESPONSE_JSON_SCHEMA.required).toEqual([
      'claims',
      'unsupported',
    ]);
  });
});
