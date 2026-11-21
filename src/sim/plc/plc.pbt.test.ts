import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CASE_1 } from '../../data/cases/case-1/scenario';
import { initialPlant } from '../plant/plant';
import { initialPlc, scanPlc } from './plc';
import type { PlcEvent, PlcState } from './plc';
import {
  BIT_ESTOP,
  BIT_RUN,
  BIT_THERMAL_TRIP,
  BIT_TORQUE_WARNING,
} from './status';

const BASE = initialPlant(CASE_1);
const WARN_DA = 280;
const DEBOUNCE_SCANS = 5;
const PICKUP_SQ = 40_000;
const TRIP_LIMIT = 252_470_000;
const T0 = 5000;

const segmentArb = fc.record({
  value: fc.oneof(
    fc.constantFrom(0, 100, 200, 279, 280, 281, 390, 600),
    fc.integer({ min: 0, max: 600 }),
  ),
  count: fc.integer({ min: 1, max: 1500 }),
});

const traceArb = fc
  .array(segmentArb, { minLength: 1, maxLength: 10 })
  .map((segments) =>
    segments.flatMap((s) => Array<number>(s.count).fill(s.value)),
  );

/** Independent reference: the scan indices at which bit 1 and the I2t trip must occur. */
function expectedIndices(trace: readonly number[]): {
  tripIdx: number;
  b1Idx: number;
} {
  let acc = 0;
  let tripIdx = -1;
  for (let i = 0; i < trace.length && tripIdx < 0; i++) {
    const c = trace[i] as number;
    acc = Math.max(0, acc + c * c - PICKUP_SQ);
    if (acc >= TRIP_LIMIT) tripIdx = i;
  }
  const last = tripIdx < 0 ? trace.length - 1 : tripIdx;
  let b1Idx = -1;
  for (let i = DEBOUNCE_SCANS; i <= last && b1Idx < 0; i++) {
    let sustained = true;
    for (let j = i - DEBOUNCE_SCANS; j <= i; j++) {
      if ((trace[j] as number) < WARN_DA) sustained = false;
    }
    if (sustained) b1Idx = i;
  }
  return { tripIdx, b1Idx };
}

describe('P14 PLC interlocks', () => {
  it('sets bit 1 after the debounce, latches it, and trips bits 2/3 with bit 0 cleared in the same scan', () => {
    fc.assert(
      fc.property(traceArb, (trace) => {
        const { tripIdx, b1Idx } = expectedIndices(trace);
        let state: PlcState = initialPlc(BASE);
        const bitEvents: Record<number, PlcEvent[]> = {};
        const alarmScans: Record<string, number[]> = {};
        const problems: string[] = [];

        for (let i = 0; i < trace.length; i++) {
          const nowMs = T0 + 100 * i;
          const plant = { ...BASE, currentDA: trace[i] as number };
          const out = scanPlc(state, plant, nowMs, CASE_1, [0, 0, 0, 0]);
          state = out.next;
          for (const e of out.events) {
            if (e.scanMs !== nowMs) problems.push('event scanMs mismatch');
            if (e.type === 'bit') (bitEvents[e.bit] ??= []).push(e);
            else (alarmScans[e.text] ??= []).push(i);
          }

          const status = state.status;
          const bit = (b: number): number => (status >> b) & 1;
          const tripped = tripIdx >= 0 && i >= tripIdx;
          const sustained = b1Idx >= 0 && i >= b1Idx;
          if (
            status & ~0xf ||
            state.registers[3] !== status ||
            bit(BIT_TORQUE_WARNING) !== (sustained ? 1 : 0) ||
            bit(BIT_THERMAL_TRIP) !== (tripped ? 1 : 0) ||
            bit(BIT_ESTOP) !== (tripped ? 1 : 0) ||
            bit(BIT_RUN) !== (tripped ? 0 : 1)
          ) {
            problems.push(`scan ${i}: status 0x${status.toString(16)}`);
          }
        }
        expect(problems).toEqual([]);
        const at = (bit: number): number[] =>
          (bitEvents[bit] ?? []).map(
            (e) => ((e as { scanMs: number }).scanMs - T0) / 100,
          );
        expect(at(BIT_TORQUE_WARNING)).toEqual(b1Idx >= 0 ? [b1Idx] : []);
        expect(alarmScans['TORQUE WARNING'] ?? []).toEqual(
          b1Idx >= 0 ? [b1Idx] : [],
        );
        expect(at(BIT_THERMAL_TRIP)).toEqual(tripIdx >= 0 ? [tripIdx] : []);
        expect(at(BIT_ESTOP)).toEqual(tripIdx >= 0 ? [tripIdx] : []);
        expect(at(BIT_RUN)).toEqual(tripIdx >= 0 ? [tripIdx] : []);
        expect(alarmScans['MOTOR OVERTEMP TRIP'] ?? []).toEqual(
          tripIdx >= 0 ? [tripIdx] : [],
        );
        expect(alarmScans['E-STOP'] ?? []).toEqual(
          tripIdx >= 0 ? [tripIdx] : [],
        );
      }),
      { numRuns: 200 },
    );
  });

  it('emits the trip events in order: bit 2, alarm, bit 3, alarm, bit 0 cleared', () => {
    let state = initialPlc(BASE);
    const plant = { ...BASE, currentDA: 390 };
    const tripScan: PlcEvent[] = [];
    for (let i = 0; i < 4000 && tripScan.length === 0; i++) {
      const out = scanPlc(state, plant, T0 + 100 * i, CASE_1, [0, 0, 0, 0]);
      state = out.next;
      if (
        out.events.some((e) => e.type === 'bit' && e.bit === BIT_THERMAL_TRIP)
      ) {
        tripScan.push(...out.events);
      }
    }
    expect(
      tripScan.map((e) =>
        e.type === 'bit'
          ? `bit${e.bit}=${e.value}:0x${e.status.toString(16)}`
          : e.text,
      ),
    ).toEqual([
      'bit2=1:0x7',
      'MOTOR OVERTEMP TRIP',
      'bit3=1:0xf',
      'E-STOP',
      'bit0=0:0xe',
    ]);
  });
});
