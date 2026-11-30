import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CASE_1 } from '../../data/cases/case-1/scenario';
import { SimError } from '../errors';
import { initialPlant } from '../plant/plant';
import { runCase } from '../scenario/run-case';
import { REGISTER_MAX, writeRegisters } from './registers';

const A = CASE_1.noise;
const BASE = initialPlant(CASE_1);

const noiseArb = fc.tuple(
  fc.integer({ min: -A.CUR, max: A.CUR }),
  fc.integer({ min: -A.TMP, max: A.TMP }),
  fc.integer({ min: -A.SPD, max: A.SPD }),
  fc.integer({ min: -A.VIB, max: A.VIB }),
);
// Extreme floats included (infinities, subnormals, huge), but never NaN.
const valueArb = fc.double({ noNaN: true });

describe('P15 register ranges (register half)', () => {
  it('every written register is within its range and status bits 4-15 are clear', () => {
    fc.assert(
      fc.property(
        valueArb,
        valueArb,
        valueArb,
        valueArb,
        fc.integer({ min: 0, max: 15 }),
        noiseArb,
        (currentDA, tempC, speedRpm, vibMmS, status, noise) => {
          const [cur, tmp, spd, sts, vib] = writeRegisters(
            { ...BASE, currentDA, tempC, speedRpm, vibMmS },
            status,
            noise,
          );
          expect(Number.isInteger(cur)).toBe(true);
          expect(Number.isInteger(tmp)).toBe(true);
          expect(Number.isInteger(spd)).toBe(true);
          expect(Number.isInteger(vib)).toBe(true);
          expect(cur).toBeGreaterThanOrEqual(0);
          expect(cur).toBeLessThanOrEqual(REGISTER_MAX.CUR);
          expect(tmp).toBeGreaterThanOrEqual(0);
          expect(tmp).toBeLessThanOrEqual(REGISTER_MAX.TMP);
          expect(spd).toBeGreaterThanOrEqual(0);
          expect(spd).toBeLessThanOrEqual(REGISTER_MAX.SPD);
          expect(vib).toBeGreaterThanOrEqual(0);
          expect(vib).toBeLessThanOrEqual(REGISTER_MAX.VIB);
          expect(sts & ~0xf).toBe(0);
          expect(sts).toBe(status);
        },
      ),
    );
  });

  it('a zero value stays zero (no noise on a stopped signal)', () => {
    fc.assert(
      fc.property(noiseArb, (noise) => {
        const regs = writeRegisters(
          { ...BASE, currentDA: 0, speedRpm: 0, vibMmS: 0, tempC: 0 },
          0,
          noise,
        );
        expect(regs).toEqual([0, 0, 0, 0, 0]);
      }),
    );
  });

  it('rejects a status word with a reserved bit set', () => {
    expect(() => writeRegisters(BASE, 0x10, [0, 0, 0, 0])).toThrow(SimError);
    expect(() => writeRegisters(BASE, 0x8000, [0, 0, 0, 0])).toThrow(SimError);
  });
});

const RAW_MAX_BY_REGISTER: Readonly<Record<number, number>> = {
  40001: REGISTER_MAX.CUR,
  40002: REGISTER_MAX.TMP,
  40003: REGISTER_MAX.SPD,
  40004: 15,
  40005: REGISTER_MAX.VIB,
};

describe('P15 register ranges (ledger half)', () => {
  it('keeps every ledger raw value within its register range for every seed', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
        const { ledger } = runCase('case-1', seed);
        let checked = 0;
        for (const e of ledger.entries) {
          if (e.register === null) continue;
          const max = RAW_MAX_BY_REGISTER[e.register] as number;
          if (!Number.isInteger(e.raw) || e.raw < 0 || e.raw > max) {
            throw new Error(`Entry ${e.id}: raw ${e.raw} outside 0-${max}`);
          }
          checked += 1;
        }
        expect(checked).toBeGreaterThan(0);
      }),
      { numRuns: 25 },
    );
  }, 120_000);
});
