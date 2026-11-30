import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CASE_1 } from '../../data/cases/case-1/scenario';
import type { PlcEvent } from '../plc/plc';
import { runCase } from './run-case';
import type { CaseRun } from './run-case';

const seedArb = fc.integer({ min: 0, max: 0xffffffff });
const NUM_RUNS = 25;
/** Each full-case run steps ~297 k ticks, so 25 runs exceed Vitest's 5 s default. */
const TEST_TIMEOUT_MS = 120_000;

type BitEvent = Extract<PlcEvent, { type: 'bit' }>;

function bitScan(run: CaseRun, bit: number, value: 0 | 1): number[] {
  return run.events
    .filter(
      (e): e is BitEvent =>
        e.type === 'bit' && e.bit === bit && e.value === value,
    )
    .map((e) => e.scanMs);
}

const noiseFree = runCase('case-1', CASE_1.defaultSeed, { noise: 'off' });

describe('P10 fixed event timing', () => {
  it(
    'puts every status change in its fixed one-second window for any seed',
    () => {
      fc.assert(
        fc.property(seedArb, (seed) => {
          const run = runCase('case-1', seed);
          const b1 = bitScan(run, 1, 1);
          const b2 = bitScan(run, 2, 1);
          const b3 = bitScan(run, 3, 1);
          const b0 = bitScan(run, 0, 0);
          expect(b1).toHaveLength(1);
          expect(b1[0]).toBeGreaterThanOrEqual(380_000);
          expect(b1[0]).toBeLessThan(381_000);
          for (const list of [b2, b3, b0]) {
            expect(list).toHaveLength(1);
            expect(list[0]).toBeGreaterThanOrEqual(605_000);
            expect(list[0]).toBeLessThan(606_000);
          }
          expect(Math.floor(run.speedDropStartMs / 1000)).toBe(370);
          expect(run.speedDropStartMs).toBe(noiseFree.speedDropStartMs);
        }),
        { numRuns: NUM_RUNS },
      );
    },
    TEST_TIMEOUT_MS,
  );
});

describe('P11 noise isolation', () => {
  it(
    'leaves PLC events and status words untouched and keeps noise within the amplitude',
    () => {
      const amp = [
        CASE_1.noise.CUR,
        CASE_1.noise.TMP,
        CASE_1.noise.SPD,
        CASE_1.noise.VIB,
      ];
      fc.assert(
        fc.property(seedArb, (seed) => {
          const run = runCase('case-1', seed);
          expect(run.events).toEqual(noiseFree.events);
          expect(run.polls).toHaveLength(noiseFree.polls.length);
          for (let i = 0; i < run.polls.length; i++) {
            const a = run.polls[i];
            const b = noiseFree.polls[i];
            if (a === undefined || b === undefined) throw new Error('missing');
            expect(a.ms).toBe(b.ms);
            expect(a.registers[3]).toBe(b.registers[3]);
            const idx = [0, 1, 2, 4] as const;
            for (let j = 0; j < 4; j++) {
              const k = idx[j] as 0 | 1 | 2 | 4;
              const diff = a.registers[k] - b.registers[k];
              if (Math.abs(diff) > (amp[j] as number)) {
                throw new Error(
                  `poll ms=${a.ms} register ${k}: noise ${diff} exceeds ${amp[j]}`,
                );
              }
              if (b.registers[k] === 0) expect(a.registers[k]).toBe(0);
            }
          }
        }),
        { numRuns: NUM_RUNS },
      );
    },
    TEST_TIMEOUT_MS,
  );
});

const BANDS = CASE_1.bands;

describe('P9 ordering invariants', () => {
  it(
    'keeps the speed, current, temperature and alarm ordering for every seed',
    () => {
      fc.assert(
        fc.property(seedArb, (seed) => {
          const { ledger } = runCase('case-1', seed);
          const firstT = (
            pick: (e: (typeof ledger.entries)[number]) => boolean,
          ): number => {
            const hit = ledger.entries.find(pick);
            if (hit === undefined) throw new Error('expected entry not found');
            return hit.t;
          };
          const spdDrop = firstT(
            (e) =>
              e.kind === 'sample' && e.code === 'SPD' && e.raw < BANDS.SPD[0],
          );
          const curHigh = firstT(
            (e) =>
              e.kind === 'sample' && e.code === 'CUR' && e.raw > BANDS.CUR[1],
          );
          const tmpHigh = firstT(
            (e) =>
              e.kind === 'sample' && e.code === 'TMP' && e.raw > BANDS.TMP[1],
          );
          expect(curHigh - spdDrop).toBeGreaterThanOrEqual(2);
          expect(curHigh).toBeLessThan(tmpHigh);
          expect(tmpHigh).toBeGreaterThanOrEqual(370);

          const alm1 = ledger.byId('EV-ALM-1');
          const alm2 = ledger.byId('EV-ALM-2');
          if (alm1 === undefined || alm2 === undefined) {
            throw new Error('EV-ALM-1 and EV-ALM-2 must exist');
          }
          expect(alm1.t).toBeLessThan(alm2.t);

          for (const e of ledger.entries) {
            if (
              (e.kind === 'sample' || e.kind === 'trend') &&
              e.code === 'TMP' &&
              e.t < 370
            ) {
              expect(e.raw).toBeLessThanOrEqual(BANDS.TMP[1]);
            }
            if (e.kind === 'trend' && e.code === 'VIB') {
              expect(e.raw).toBeGreaterThanOrEqual(BANDS.VIB[0]);
              expect(e.raw).toBeLessThanOrEqual(BANDS.VIB[1]);
            }
          }
        }),
        { numRuns: NUM_RUNS },
      );
    },
    TEST_TIMEOUT_MS,
  );
});

describe('P12 ledger completeness', () => {
  it(
    'holds exactly the specified alarms, notes and status changes for every seed',
    () => {
      fc.assert(
        fc.property(seedArb, (seed) => {
          const { ledger } = runCase('case-1', seed);
          const pick = <K extends (typeof ledger.entries)[number]['kind']>(
            kind: K,
          ) =>
            ledger.entries.filter(
              (e): e is Extract<typeof e, { kind: K }> => e.kind === kind,
            );

          expect(
            pick('alarm').map((e) => [e.id, e.t, e.n, e.text, e.witness]),
          ).toEqual([
            ['EV-ALM-1', 380, 1, 'TORQUE WARNING', 'logbook'],
            ['EV-ALM-2', 605, 2, 'MOTOR OVERTEMP TRIP', 'logbook'],
            ['EV-ALM-3', 605, 3, 'E-STOP', 'logbook'],
          ]);

          expect(
            pick('note').map((e) => [e.id, e.t, e.n, e.text, e.witness]),
          ).toEqual([
            [
              'EV-NOTE-1',
              -129000,
              1,
              'Motor running warm, replaced fan cover \u2014 monitor.',
              'day-shift',
            ],
            [
              'EV-NOTE-2',
              340,
              2,
              'rattle near line 3 guide rail.',
              'night-watch',
            ],
            [
              'EV-NOTE-3',
              660,
              3,
              'Line 3 down. Overtemp trip. Motor again?',
              'night-watch',
            ],
          ]);

          expect(
            pick('status-change').map((e) => [e.id, e.t, e.bit, e.value]),
          ).toEqual([
            ['EV-STS-015620-B1', 380, 1, 1],
            ['EV-STS-020005-B2', 605, 2, 1],
            ['EV-STS-020005-B3', 605, 3, 1],
            ['EV-STS-020005-B0', 605, 0, 0],
          ]);
        }),
        { numRuns: NUM_RUNS },
      );
    },
    TEST_TIMEOUT_MS,
  );
});
