import { describe, expect, it } from 'vitest';
import { CASE_1 } from '../../data/cases/case-1/scenario';
import { initialPlant, plantStartMs, stepPlant } from './plant';
import type { PlantState } from './plant';

const STEP = 100;
const RUN_OFF_MS = 605_600; // the plant sees the cleared run bit from this tick

/** Steps the plant from tick 0 through `untilMs`, calling `onTick` for every tick. */
function simulate(
  untilMs: number,
  onTick: (ms: number, state: PlantState) => void,
  runAt: (ms: number) => boolean = (ms) => ms < RUN_OFF_MS,
): void {
  let state = initialPlant(CASE_1);
  for (let ms = plantStartMs(CASE_1); ms <= untilMs; ms += STEP) {
    state = stepPlant(state, runAt(ms), ms, CASE_1);
    onTick(ms, state);
  }
}

describe('load-drag ramp', () => {
  it('runs 120 dA at 370.0 to 136 dA at 380.0 in integer dA, at most 1 dA per scan', () => {
    const current = new Map<number, number>();
    simulate(381_000, (ms, s) => current.set(ms, s.currentDA));

    expect(current.get(370_000)).toBe(120);
    expect(current.get(380_000)).toBe(136);
    for (let ms = -28_800_000; ms <= 370_000; ms += STEP * 1000) {
      expect(current.get(ms)).toBe(120);
    }
    for (let ms = 370_100; ms <= 380_000; ms += STEP) {
      const now = current.get(ms) as number;
      const before = current.get(ms - STEP) as number;
      expect(Number.isInteger(now)).toBe(true);
      expect(now - before).toBeGreaterThanOrEqual(0);
      expect(now - before).toBeLessThanOrEqual(1);
      expect(now).toBeGreaterThanOrEqual(120);
      expect(now).toBeLessThanOrEqual(136);
    }
  });

  it('then slews to the 39 A limit at 6 A per scan from 380.1', () => {
    const current = new Map<number, number>();
    simulate(381_000, (ms, s) => current.set(ms, s.currentDA));
    expect(
      [380_100, 380_200, 380_300, 380_400, 380_500].map((m) => current.get(m)),
    ).toEqual([196, 256, 316, 376, 390]);
    expect(current.get(380_600)).toBe(390);
  });
});

describe('jam vibration spike', () => {
  it('jumps to 18.00 mm/s at 370.5, decays to 6.50 by 372.0, stays elevated, then 0.30 after run-off', () => {
    const vib = new Map<number, number>();
    simulate(606_000, (ms, s) => vib.set(ms, s.vibMmS));

    expect(vib.get(370_000)).toBe(2.1);
    expect(vib.get(370_400)).toBeLessThan(18);
    expect(vib.get(370_500)).toBe(18);
    expect(vib.get(372_000)).toBe(6.5);
    for (let ms = 372_000; ms <= 470_000; ms += STEP) {
      expect(vib.get(ms)).toBe(6.5);
    }
    expect(vib.get(480_000)).toBe(4);
    expect(vib.get(605_500)).toBe(4);
    expect(vib.get(605_600)).toBe(0.3);
  });
});

describe('stall timer', () => {
  it('sees speed below 600 first at 376.2 and enters current limit at 380.0, not before', () => {
    let firstBelow: number | null = null;
    const mode = new Map<number, string>();
    simulate(381_000, (ms, s) => {
      if (firstBelow === null && s.speedRpm < 600) firstBelow = ms;
      mode.set(ms, s.drive.mode);
    });
    expect(firstBelow).toBe(376_200);
    expect(mode.get(379_900)).toBe('normal');
    expect(mode.get(380_000)).toBe('current-limit');
    expect(mode.get(380_100)).toBe('current-limit');
  });
});

describe('run off', () => {
  it('opens the contactor: speed and current drop to 0 on the tick after the run bit clears', () => {
    const at = new Map<number, PlantState>();
    simulate(606_000, (ms, s) => at.set(ms, s));
    expect(at.get(605_500)?.currentDA).toBe(390);
    expect(at.get(605_600)?.currentDA).toBe(0);
    expect(at.get(605_600)?.speedRpm).toBe(0);
  });
});
