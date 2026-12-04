import { SCAN_MS, POLL_MS, msToT } from '../clock';
import { WITNESS_BY_CODE } from '../historian/evidence';
import type {
  AlarmEntry,
  EvidenceEntry,
  EvidenceLedger,
  StatusChangeEntry,
  WireTapRecord,
} from '../historian/evidence';
import { alarmId, statusChangeId } from '../historian/ids';
import { buildLedger } from '../historian/ledger';
import { poll } from '../historian/poller';
import { alarmSummary, statusChangeSummary } from '../historian/summary';
import type { RegisterBlock } from '../modbus/frames';
import { initialPlant, plantStartMs, stepPlant } from '../plant/plant';
import { initialPlc, scanPlc } from '../plc/plc';
import type { PlcEvent } from '../plc/plc';
import { BIT_RUN, hasBit } from '../plc/status';
import type { NoiseDraws } from '../plc/registers';
import { assertValidSeed, nextIntInRange } from '../prng';
import type { CaseId } from './case-id';
import { getCaseNotes, getCaseScript } from './registry';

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
  caseId: CaseId;
  seed: number;
  noise: 'seeded' | 'off';
  /** PLC events in emission order; every event carries its `scanMs`. */
  events: readonly PlcEvent[];
  /** Register snapshots at every poll tick, in tick order. */
  polls: readonly PollSnapshot[];
  /** First tick (ms) at which the noise-free speed is below nominal. */
  speedDropStartMs: number;
  /** The evidence ledger, including the retained wire-tap bytes. */
  ledger: EvidenceLedger;
}

/** Converts one PLC event to a ledger entry. Alarm numbers follow emission order. */
function eventEntry(
  event: PlcEvent,
  nextAlarmN: number,
): StatusChangeEntry | AlarmEntry {
  const t = msToT(event.scanMs);
  if (event.type === 'bit') {
    return {
      kind: 'status-change',
      id: statusChangeId(t, event.bit),
      t,
      witness: WITNESS_BY_CODE.STS,
      register: 40004,
      raw: event.status,
      bit: event.bit,
      value: event.value,
      scanMs: event.scanMs,
      summary: statusChangeSummary(event.bit, event.value),
    };
  }
  return {
    kind: 'alarm',
    id: alarmId(nextAlarmN),
    t,
    witness: WITNESS_BY_CODE.STS,
    n: nextAlarmN,
    text: event.text,
    register: null,
    raw: null,
    scanMs: event.scanMs,
    summary: alarmSummary(nextAlarmN, event.text),
  };
}

/**
 * Runs the whole case from `seed`. Tick k runs at `-28 800 000 + 100 k`:
 * plant step, four PRNG draws (CUR, TMP, SPD, VIB, taken on every scan),
 * then one PLC scan. Pure and deterministic.
 */
export function runCase(
  caseId: CaseId,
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
  const simEntries: EvidenceEntry[] = [];
  const wireTap: WireTapRecord[] = [];
  let transactionId = 1;
  let alarmCount = 0;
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
    for (const e of out.events) {
      events.push(e);
      if (e.type === 'alarm') alarmCount += 1;
      simEntries.push(eventEntry(e, alarmCount));
    }

    const kind =
      ms >= 0
        ? ms % POLL_MS === 0
          ? 'window'
          : null
        : ms % trendMs === 0
          ? 'trend'
          : null;
    if (kind !== null) {
      const t = msToT(ms);
      polls.push({ ms, t, kind, registers: plc.registers });
      const result = poll(plc.registers, t, transactionId, kind);
      transactionId += 1;
      for (const entry of result.entries) simEntries.push(entry);
      wireTap.push(result.wireTap);
    }
  }

  return {
    caseId,
    seed,
    noise: noiseMode,
    events,
    polls,
    speedDropStartMs,
    ledger: buildLedger(simEntries, getCaseNotes(caseId), wireTap),
  };
}
