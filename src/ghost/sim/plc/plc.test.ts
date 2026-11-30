import { describe, expect, it } from 'vitest';
import { CASE_1 } from '../../data/cases/case-1/scenario';
import { initialPlant, plantStartMs, stepPlant } from '../plant/plant';
import { initialPlc, scanPlc } from './plc';
import type { PlcEvent } from './plc';
import { assertStatusWord, clearBit, hasBit, setBit } from './status';
import { SimError } from '../errors';

/** Plant + PLC closed loop with zero noise, as the case runner will run it. */
function runClosedLoop(untilMs: number): {
  events: PlcEvent[];
  i2tAt: Map<number, number>;
  statusAt: Map<number, number>;
} {
  let plant = initialPlant(CASE_1);
  let plc = initialPlc(plant);
  const events: PlcEvent[] = [];
  const i2tAt = new Map<number, number>();
  const statusAt = new Map<number, number>();
  for (let ms = plantStartMs(CASE_1); ms <= untilMs; ms += 100) {
    plant = stepPlant(plant, hasBit(plc.status, 0), ms, CASE_1);
    const out = scanPlc(plc, plant, ms, CASE_1, [0, 0, 0, 0]);
    plc = out.next;
    events.push(...out.events);
    if (ms >= 605_000 && ms <= 606_000) i2tAt.set(ms, plc.i2t);
    statusAt.set(ms, plc.status);
  }
  return { events, i2tAt, statusAt };
}

describe('Case 1 closed loop (design timeline, noise-free)', () => {
  const run = runClosedLoop(606_000);

  it('sets the torque warning at 380.8', () => {
    const bit1 = run.events.filter((e) => e.type === 'bit' && e.bit === 1);
    expect(bit1).toEqual([
      { type: 'bit', bit: 1, value: 1, status: 3, scanMs: 380_800 },
    ]);
    expect(run.events.filter((e) => e.type === 'alarm').slice(0, 1)).toEqual([
      { type: 'alarm', text: 'TORQUE WARNING', scanMs: 380_800 },
    ]);
  });

  it('trips on the I2t accumulator at 605.5, 0.1 s either side of the limit', () => {
    expect(run.i2tAt.get(605_400)).toBe(252_411_768);
    expect(run.i2tAt.get(605_500)).toBe(252_523_868);
    const trip = run.events
      .filter((e) => e.scanMs >= 605_000)
      .map((e) =>
        e.type === 'bit'
          ? `bit${e.bit}=${e.value}@${e.scanMs}`
          : `${e.text}@${e.scanMs}`,
      );
    expect(trip).toEqual([
      'bit2=1@605500',
      'MOTOR OVERTEMP TRIP@605500',
      'bit3=1@605500',
      'E-STOP@605500',
      'bit0=0@605500',
    ]);
  });

  it('walks the status word 1 -> 3 -> 14', () => {
    expect(run.statusAt.get(380_700)).toBe(1);
    expect(run.statusAt.get(380_800)).toBe(3);
    expect(run.statusAt.get(605_400)).toBe(3);
    expect(run.statusAt.get(605_500)).toBe(14);
    expect(run.statusAt.get(606_000)).toBe(14);
  });
});

describe('status helpers', () => {
  it('sets, clears and validates bits', () => {
    expect(setBit(1, 1)).toBe(3);
    expect(clearBit(15, 0)).toBe(14);
    expect(hasBit(14, 0)).toBe(false);
    expect(() => assertStatusWord(14)).not.toThrow();
    expect(() => assertStatusWord(16)).toThrow(SimError);
    expect(() => assertStatusWord(-1)).toThrow(SimError);
  });
});
