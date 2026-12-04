import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CASE_IDS, DEFAULT_CASE_ID, isCaseId } from './case-id';

/**
 * P1 CaseId: `isCaseId` accepts exactly the three declared ids. The finite set
 * is an `it.each`; the property covers everything else, with a vacuity guard
 * that counts each kind of non-id it claims to try.
 */

type Kind = 'near-miss' | 'random-string' | 'non-string';
interface Tagged {
  kind: Kind;
  value: unknown;
}

const nearMiss: fc.Arbitrary<Tagged> = fc
  .tuple(
    fc.constantFrom(...CASE_IDS),
    fc.constantFrom(
      (id: string) => id.toUpperCase(),
      (id: string) => `${id[0]!.toUpperCase()}${id.slice(1)}`,
      (id: string) => ` ${id}`,
      (id: string) => `${id} `,
      (id: string) => `${id}\n`,
      (id: string) => id.replace('-', ''),
      (id: string) => `${id}0`,
      (id: string) => id.slice(0, -1),
      () => 'case-0',
      () => 'case-4',
      () => 'case-',
      () => '',
    ),
  )
  .map(([id, mutate]) => ({ kind: 'near-miss' as const, value: mutate(id) }))
  .filter((t) => !(CASE_IDS as readonly unknown[]).includes(t.value));

const randomString: fc.Arbitrary<Tagged> = fc
  .string()
  .filter((s) => !(CASE_IDS as readonly string[]).includes(s))
  .map((value) => ({ kind: 'random-string' as const, value }));

const nonString: fc.Arbitrary<Tagged> = fc
  .oneof(
    fc.integer(),
    fc.double({ noNaN: false }),
    fc.boolean(),
    fc.constant(null),
    fc.constant(undefined),
    fc.object(),
    fc.array(fc.string()),
    fc.constant(['case-1']),
    fc.constant({ caseId: 'case-1' }),
    fc.constant(new String('case-1')),
  )
  .map((value) => ({ kind: 'non-string' as const, value }));

const notAnId: fc.Arbitrary<Tagged> = fc.oneof(
  { weight: 4, arbitrary: nearMiss },
  { weight: 3, arbitrary: randomString },
  { weight: 3, arbitrary: nonString },
);

describe('P1 CaseId', () => {
  it('CASE_IDS has three unique members in order and contains DEFAULT_CASE_ID', () => {
    expect(CASE_IDS).toEqual(['case-1', 'case-2', 'case-3']);
    expect(new Set(CASE_IDS).size).toBe(3);
    expect(CASE_IDS).toContain(DEFAULT_CASE_ID);
  });

  it.each(CASE_IDS)('isCaseId accepts %s', (id) => {
    expect(isCaseId(id)).toBe(true);
  });

  it('isCaseId rejects near misses, other strings and non-strings', () => {
    const seen: Record<Kind, number> = {
      'near-miss': 0,
      'random-string': 0,
      'non-string': 0,
    };
    fc.assert(
      fc.property(notAnId, ({ kind, value }) => {
        seen[kind] += 1;
        expect(isCaseId(value)).toBe(false);
      }),
      { numRuns: 300 },
    );
    // Vacuity guard: every branch was actually tried.
    expect(seen['near-miss']).toBeGreaterThan(0);
    expect(seen['random-string']).toBeGreaterThan(0);
    expect(seen['non-string']).toBeGreaterThan(0);
  });
});
