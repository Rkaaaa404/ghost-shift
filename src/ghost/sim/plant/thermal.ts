import { SCAN_MS } from '../clock';
import type { CaseScript } from '../scenario/types';

/** Steady-state target and time constant for one tick's inputs. */
export interface ThermalEntry {
  tssC: number;
  tauS: number;
}

export interface ThermalState {
  tempC: number;
  /** Delay line of `deadTimeScans` entries, oldest first. */
  line: readonly ThermalEntry[];
}

/** Tss = run ? tempC + c (iA^2 - Inom^2) : ambient; tau by run state. iA = dA / 10. */
export function thermalEntry(
  run: boolean,
  currentDA: number,
  script: CaseScript,
): ThermalEntry {
  const { thermal, nominal } = script;
  const iA = currentDA / 10;
  const tssC = run
    ? nominal.tempC +
      thermal.copperCoeffCPerA2 *
        (iA * iA - nominal.currentA * nominal.currentA)
    : thermal.ambientC;
  return { tssC, tauS: run ? thermal.tauRunningS : thermal.tauStoppedS };
}

/** Starts at the steady state of the given inputs, with the delay line full of it. */
export function initialThermal(
  run: boolean,
  currentDA: number,
  script: CaseScript,
): ThermalState {
  const entry = thermalEntry(run, currentDA, script);
  return {
    tempC: entry.tssC,
    line: Array.from({ length: script.thermal.deadTimeScans }, () => entry),
  };
}

/**
 * One scan. `run` and `currentDA` are the previous tick's values (index k-1);
 * the model responds to the entry from `deadTimeScans` scans earlier.
 */
export function stepThermal(
  prev: ThermalState,
  run: boolean,
  currentDA: number,
  script: CaseScript,
): ThermalState {
  const queued = [...prev.line, thermalEntry(run, currentDA, script)];
  const delayed = queued[0] as ThermalEntry;
  const tempC =
    prev.tempC +
    ((delayed.tssC - prev.tempC) * SCAN_MS) / (delayed.tauS * 1000);
  return { tempC, line: queued.slice(1) };
}
