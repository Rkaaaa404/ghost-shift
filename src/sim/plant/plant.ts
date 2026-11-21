import { evalKeyframes } from '../scenario/keyframes';
import type { CaseScript } from '../scenario/types';
import { initialDrive, stepDrive } from './drive';
import type { DriveState } from './drive';
import { initialThermal, stepThermal } from './thermal';
import type { ThermalState } from './thermal';

/** Noise-free plant state in engineering units. Contains no PRNG input. */
export interface PlantState {
  /** The PLC run bit that governed this tick (from the previous scan). */
  run: boolean;
  speedRpm: number;
  /** Motor current in integer deci-amperes. */
  currentDA: number;
  tempC: number;
  vibMmS: number;
  drive: DriveState;
  thermal: ThermalState;
}

/** Simulated time (ms) of tick 0: the start of the context trend. */
export function plantStartMs(script: CaseScript): number {
  return script.trend.startT * 1000;
}

/** State before tick 0: steady state with the line running. */
export function initialPlant(script: CaseScript): PlantState {
  const ms = plantStartMs(script);
  const drive = initialDrive(script, ms);
  const thermal = initialThermal(true, drive.currentDA, script);
  return {
    run: true,
    speedRpm: evalKeyframes(script.speedProfile, ms),
    currentDA: drive.currentDA,
    tempC: thermal.tempC,
    vibMmS: evalKeyframes(script.vibProfile, ms),
    drive,
    thermal,
  };
}

/**
 * One plant step at `ms`. Explicit Euler: the run bit is the PLC's from the
 * previous scan, and the thermal model reads the previous tick's current.
 */
export function stepPlant(
  prev: PlantState,
  prevRunBit: boolean,
  ms: number,
  script: CaseScript,
): PlantState {
  const speedRpm = prevRunBit ? evalKeyframes(script.speedProfile, ms) : 0;
  const drive = stepDrive(prev.drive, prevRunBit, speedRpm, ms, script);
  // The thermal input is the previous tick's own (run, current) pair.
  const thermal = stepThermal(prev.thermal, prev.run, prev.currentDA, script);
  const vibMmS = prevRunBit
    ? evalKeyframes(script.vibProfile, ms)
    : script.vibStoppedMmS;
  return {
    run: prevRunBit,
    speedRpm,
    currentDA: drive.currentDA,
    tempC: thermal.tempC,
    vibMmS,
    drive,
    thermal,
  };
}
