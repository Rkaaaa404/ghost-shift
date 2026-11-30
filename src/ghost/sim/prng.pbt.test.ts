import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_SEED, assertValidSeed, nextIntInRange, nextUint32 } from './prng';

const seedArb = fc.integer({ min: 0, max: MAX_SEED });

function sequence(seed: number, n: number): number[] {
  const out: number[] = [];
  let state = seed;
  for (let i = 0; i < n; i++) {
    const d = nextUint32(state);
    out.push(d.value);
    state = d.state;
  }
  return out;
}

describe('P1 prng', () => {
  it('same seed gives the same sequence', () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        expect(sequence(seed, 50)).toEqual(sequence(seed, 50));
      }),
    );
  });

  it('draws are uint32 and state stays uint32', () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const d = nextUint32(seed);
        expect(
          Number.isInteger(d.value) && d.value >= 0 && d.value <= MAX_SEED,
        ).toBe(true);
        expect(
          Number.isInteger(d.state) && d.state >= 0 && d.state <= MAX_SEED,
        ).toBe(true);
      }),
    );
  });

  it('nextIntInRange stays within [lo, hi]', () => {
    fc.assert(
      fc.property(
        seedArb,
        fc.integer({ min: -1000, max: 1000 }),
        fc.nat({ max: 5000 }),
        (seed, lo, span) => {
          const hi = lo + span;
          let state = seed;
          for (let i = 0; i < 20; i++) {
            const d = nextIntInRange(state, lo, hi);
            expect(d.value).toBeGreaterThanOrEqual(lo);
            expect(d.value).toBeLessThanOrEqual(hi);
            state = d.state;
          }
        },
      ),
    );
  });

  it('invalid seeds throw RangeError', () => {
    const bad = fc.oneof(
      fc.integer({ min: -1000, max: -1 }),
      fc.integer({ min: MAX_SEED + 1, max: MAX_SEED + 1000 }),
      fc.double({ noNaN: false }).filter((x) => !Number.isInteger(x)),
    );
    fc.assert(
      fc.property(bad, (seed) => {
        expect(() => assertValidSeed(seed)).toThrow(RangeError);
      }),
    );
  });

  it('valid seeds do not throw', () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        expect(() => assertValidSeed(seed)).not.toThrow();
      }),
    );
  });
});
