import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CASE_IDS } from '../sim';
import {
  getEngineCase,
  isRegisteredCase,
  registeredCaseIds,
} from './case-registry';

/**
 * P3 unregistered ids: the declared ids with no engine entry are a finite set
 * (`it.each`); arbitrary strings go through the property, with a vacuity guard.
 */

const unregistered = CASE_IDS.filter((id) => !registeredCaseIds().includes(id));

describe('P3 engine registry, unregistered ids', () => {
  it('has declared ids that are not registered yet', () => {
    expect(unregistered.length).toBeGreaterThan(0);
  });

  it.each(unregistered)('%s is not registered and throws', (id) => {
    expect(isRegisteredCase(id)).toBe(false);
    expect(() => getEngineCase(id)).toThrow(
      new RangeError(`Unknown case ID: ${id}`),
    );
  });

  it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
    'does not answer for the Object.prototype key %s',
    (key) => {
      expect(isRegisteredCase(key)).toBe(false);
      expect(() => getEngineCase(key as never)).toThrow(RangeError);
    },
  );

  it('rejects arbitrary strings and non-strings', () => {
    const seen = { string: 0, other: 0 };
    const arb = fc.oneof(
      { weight: 3, arbitrary: fc.string() },
      {
        weight: 2,
        arbitrary: fc.oneof(
          fc.integer(),
          fc.constant(null),
          fc.constant(undefined),
          fc.object(),
        ),
      },
    );
    fc.assert(
      fc.property(arb, (value) => {
        const known = registeredCaseIds() as readonly unknown[];
        fc.pre(!known.includes(value));
        seen[typeof value === 'string' ? 'string' : 'other'] += 1;
        expect(isRegisteredCase(value)).toBe(false);
        expect(() => getEngineCase(value as never)).toThrow(RangeError);
      }),
      { numRuns: 200 },
    );
    expect(seen.string).toBeGreaterThan(0);
    expect(seen.other).toBeGreaterThan(0);
  });
});
