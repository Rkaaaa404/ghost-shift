import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CASE_1 } from '../../data/cases/case-1/scenario';
import { evalKeyframes } from '../scenario/keyframes';
import { ampsToDA, loadTargetDA, stepDrive } from './drive';
import type { DriveState } from './drive';
import { initialThermal, stepThermal, thermalEntry } from './thermal';

const LIMIT_DA = ampsToDA(CASE_1.drive.currentLimitA);
const TOL = 1e-9;

const inputArb = fc.record({
  run: fc.boolean(),
  currentDA: fc.integer({ min: 0, max: LIMIT_DA }),
});

describe('P16 thermal model', () => {
  it('each step lands between the previous temperature and the delayed target', () => {
    fc.assert(
      fc.property(
        inputArb,
        fc.array(inputArb, { minLength: 1, maxLength: 600 }),
        (start, inputs) => {
          let state = initialThermal(start.run, start.currentDA, CASE_1);
          for (const input of inputs) {
            const target = (
              state.line[0] ?? thermalEntry(input.run, input.currentDA, CASE_1)
            ).tssC;
            const next = stepThermal(state, input.run, input.currentDA, CASE_1);
            const lo = Math.min(state.tempC, target) - TOL;
            const hi = Math.max(state.tempC, target) + TOL;
            expect(next.tempC).toBeGreaterThanOrEqual(lo);
            expect(next.tempC).toBeLessThanOrEqual(hi);
            expect(next.line).toHaveLength(CASE_1.thermal.deadTimeScans);
            state = next;
          }
        },
      ),
    );
  });

  it('converges monotonically to the target under constant current', () => {
    fc.assert(
      fc.property(inputArb, inputArb, (start, hold) => {
        let state = initialThermal(start.run, start.currentDA, CASE_1);
        const target = thermalEntry(hold.run, hold.currentDA, CASE_1).tssC;
        const dir = Math.sign(target - state.tempC);
        let prevT = state.tempC;
        let monotone = true;
        let overshoot = false;
        const steps = CASE_1.thermal.deadTimeScans + 3000;
        for (let i = 0; i < steps; i++) {
          state = stepThermal(state, hold.run, hold.currentDA, CASE_1);
          const delta = state.tempC - prevT;
          if (dir === 0 ? Math.abs(delta) > TOL : delta * dir < -TOL) {
            monotone = false;
          }
          if ((target - state.tempC) * dir < -TOL) overshoot = true;
          prevT = state.tempC;
        }
        expect(monotone).toBe(true);
        expect(overshoot).toBe(false);
      }),
      { numRuns: 25 },
    );
  });
});
describe('P16 drive current', () => {
  it('never exceeds the limit, is an integer, and is 0 when not running', () => {
    const modeArb = fc.constantFrom<DriveState['mode']>(
      'normal',
      'current-limit',
    );
    fc.assert(
      fc.property(
        modeArb,
        fc.integer({ min: 0, max: LIMIT_DA }),
        fc.boolean(),
        fc.integer({ min: 0, max: 1500 }),
        fc.integer({ min: -28_800, max: 900 }),
        fc.option(fc.integer({ min: -28_800_000, max: 900_000 }), {
          nil: null,
        }),
        (mode, currentDA, run, speed, tSec, since) => {
          const next = stepDrive(
            { mode, stallSinceMs: since, currentDA },
            run,
            speed,
            tSec * 1000,
            CASE_1,
          );
          expect(Number.isInteger(next.currentDA)).toBe(true);
          expect(next.currentDA).toBeGreaterThanOrEqual(0);
          expect(next.currentDA).toBeLessThanOrEqual(LIMIT_DA);
          if (!run) expect(next.currentDA).toBe(0);
        },
      ),
    );
  });

  it('in normal mode the current equals the rounded loadProfile target and never exceeds 136', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -288_000, max: 3_799 }), // first tick, in scans (-28.8 ks..379.9 s)
        fc.integer({ min: 1, max: 200 }),
        (startTick, count) => {
          const startMs = startTick * 100;
          let state: DriveState = {
            mode: 'normal',
            stallSinceMs: null,
            currentDA: loadTargetDA(CASE_1, startMs - 100),
          };
          for (let i = 0; i < count; i++) {
            const ms = startMs + 100 * i;
            if (ms > 380_000) break;
            const speed = evalKeyframes(CASE_1.speedProfile, ms);
            const wasNormal = state.mode === 'normal';
            state = stepDrive(state, true, speed, ms, CASE_1);
            if (wasNormal) {
              expect(state.currentDA).toBe(
                Math.round(10 * evalKeyframes(CASE_1.loadProfile, ms)),
              );
              expect(state.currentDA).toBeLessThanOrEqual(136);
            }
          }
        },
      ),
    );
  });
});
