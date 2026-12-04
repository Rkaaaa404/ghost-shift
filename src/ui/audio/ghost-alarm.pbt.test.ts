import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Verdict } from '../../engine';
import type { AlarmLevel } from '../scene-model';
import { initialAlarmLevel, nextAlarmLevel } from './ghost-alarm';

/** P-N1: the ghost level stays in 0 to 3, falls only on a supported verdict, and counts wrong ones up to 3. */

type Branch = 'all-wrong' | 'supported-first' | 'supported-middle' | 'supported-last' | 'empty';
const counts: Record<Branch, number> = {
  'all-wrong': 0,
  'supported-first': 0,
  'supported-middle': 0,
  'supported-last': 0,
  empty: 0,
};

const wrong = fc.constantFrom<Verdict>('contradicted', 'insufficient');
const levelArb = fc.constantFrom<AlarmLevel>(0, 1, 2, 3);

const listArb = fc.oneof(
  {
    weight: 3,
    arbitrary: fc
      .array(wrong, { minLength: 1, maxLength: 8 })
      .map((v) => ({ branch: 'all-wrong' as Branch, v })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(fc.array(wrong, { maxLength: 4 }), fc.array(wrong, { maxLength: 4 }))
      .map(([head, tail]) => ({
        branch: 'supported-middle' as Branch,
        v: [...head, 'supported' as Verdict, ...tail],
      })),
  },
  {
    weight: 1,
    arbitrary: fc
      .array(wrong, { maxLength: 4 })
      .map((tail) => ({ branch: 'supported-first' as Branch, v: ['supported' as Verdict, ...tail] })),
  },
  {
    weight: 1,
    arbitrary: fc
      .array(wrong, { maxLength: 4 })
      .map((head) => ({ branch: 'supported-last' as Branch, v: [...head, 'supported' as Verdict] })),
  },
  { weight: 1, arbitrary: fc.constant({ branch: 'empty' as Branch, v: [] as Verdict[] }) },
);

describe('ghost alarm level (P-N1)', () => {
  it('stays in range, resets on supported, and counts wrong verdicts up to 3', () => {
    fc.assert(
      fc.property(levelArb, listArb, (start, { branch, v }) => {
        counts[branch] += 1;
        let level: AlarmLevel = start;
        for (const verdict of v) {
          const next = nextAlarmLevel(level, verdict);
          expect(next).toBeGreaterThanOrEqual(0);
          expect(next).toBeLessThanOrEqual(3);
          if (verdict === 'supported') {
            expect(next).toBe(0);
          } else {
            expect(next).toBe(Math.min(3, level + 1));
          }
          level = next;
        }
        if (!v.includes('supported')) {
          expect(level).toBe(Math.min(3, start + v.length));
        }
      }),
      { numRuns: 200 },
    );
  });

  it('gives a level in range, and 0 for no verdict or a supported one', () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 20 }),
        fc.constantFrom<Verdict | null>(null, 'supported', 'contradicted', 'insufficient'),
        (n, verdict) => {
          const level = initialAlarmLevel(n, verdict);
          expect(level).toBeGreaterThanOrEqual(0);
          expect(level).toBeLessThanOrEqual(3);
          if (verdict === null || verdict === 'supported') expect(level).toBe(0);
          else expect(level).toBe(Math.min(3, n));
        },
      ),
      { numRuns: 200 },
    );
  });

  it('has every branch counted above zero', () => {
    // Counts accumulate in the property above, which runs first in this file.
    expect(counts['all-wrong']).toBeGreaterThan(0);
    expect(counts['supported-first']).toBeGreaterThan(0);
    expect(counts['supported-middle']).toBeGreaterThan(0);
    expect(counts['supported-last']).toBeGreaterThan(0);
    expect(counts.empty).toBeGreaterThan(0);
  });
});
