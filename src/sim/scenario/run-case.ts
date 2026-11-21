import { SCAN_MS, POLL_MS, msToT } from '../clock';
import type { RegisterBlock } from '../modbus/frames';
import { initialPlant, plantStartMs, stepPlant } from '../plant/plant';
import { initialPlc, scanPlc } from '../plc/plc';
import type { PlcEvent } from '../plc/plc';
import { BIT_RUN, hasBit } from '../plc/status';
import type { NoiseDraws } from '../plc/registers';
import { assertValidSeed, nextIntInRange } from '../prng';
import { getCaseScript } from './registry';

export interface RunCaseOptions {
  /** `'seeded'` (default) adds PRNG noise to the registers; `'off'` writes raw0 values. */
  noise?: 'seeded' | 'off';
}

/** The register block at one poll tick. */
export interface PollSnapshot {
  /** Simulated time of the tick in ms. */
  ms: number;
  /** Floor of ms / 1000. */
  t: number;
  /** `window`: 1 Hz poll in [0, windowEndT]. `trend`: 1/min poll before the window. */
  kind: 'window' | 'trend';
  registers: RegisterBlock;
}

export interface CaseRun {
  caseId: string;
  seed: number;
  noise: 'seeded' | 'off';
  /** PLC events in emission order; every event carries its `scanMs`. */
  events: readonly PlcEvent[];
  /** Register snapshots at every poll tick, in tick order. */
  polls: readonly PollSnapshot[];
  /** First tick (ms) at which the noise-free speed is below nominal. */
  speedDropStartMs: number;
}

/**
 * Runs the whole case from `seed`. Tick k runs at `-28 800 000 + 100 k`:
 * plant step, four PRNG draws (CUR, TMP, SPD, VIB, taken on every scan),
 * then one PLC scan. Pure and deterministic.
 */
export function runCase(
  caseId: string,
  seed: number,
  options: RunCaseOptions = {},
): CaseRun {
  assertValidSeed(seed);
  const noiseMode = options.noise ?? 'seeded';
  const script = getCaseScript(caseId);
  const startMs = plantStartMs(script);
  const endMs = script.windowEndT * 1000;
  const trendMs = script.trend.periodS * 1000;

  let plant = initialPlant(script);
  let plc = initialPlc(plant);
  let rng = seed;
  const events: PlcEvent[] = [];
  const polls: PollSnapshot[] = [];
  let speedDropStartMs = -1;
  const amp = script.noise;

  for (let ms = startMs; ms <= endMs; ms += SCAN_MS) {
    plant = stepPlant(plant, hasBit(plc.status, BIT_RUN), ms, script);
    if (speedDropStartMs < 0 && plant.speedRpm < script.nominal.speedRpm) {
      speedDropStartMs = ms;
    }

    const draws: [number, number, number, number] = [0, 0, 0, 0];
    const amps = [amp.CUR, amp.TMP, amp.SPD, amp.VIB] as const;
    for (let i = 0; i < 4; i++) {
      const a = amps[i] as number;
      const d = nextIntInRange(rng, -a, a);
      rng = d.state;
      draws[i] = noiseMode === 'seeded' ? d.value : 0;
    }
    const noise: NoiseDraws = draws;

    const out = scanPlc(plc, plant, ms, script, noise);
    plc = out.next;
    for (const e of out.events) events.push(e);

    if (ms >= 0) {
      if (ms % POLL_MS === 0) {
        polls.push({
          ms,
          t: msToT(ms),
          kind: 'window',
          registers: plc.registers,
        });
      }
    } else if (ms % trendMs === 0) {
      polls.push({
        ms,
        t: msToT(ms),
        kind: 'trend',
        registers: plc.registers,
      });
    }
  }

  return {
    caseId,
    seed,
    noise: noiseMode,
    events,
    polls,
    speedDropStartMs,
  };
}
