import { evalKeyframes } from '../scenario/keyframes';
import type { CaseScript } from '../scenario/types';

/** Current is held as integer deci-amperes (dA, 0.1 A), the CUR register scale. */
export type DriveMode = 'normal' | 'current-limit';

export interface DriveState {
  mode: DriveMode;
  /** ms at which speed first dropped below the stall speed (null while above). */
  stallSinceMs: number | null;
  currentDA: number;
}

/** Script amperes converted once to integer dA. */
export function ampsToDA(amps: number): number {
  return Math.round(amps * 10);
}

/** Normal-mode current target in dA: the load-drag profile, capped at the limit. */
export function loadTargetDA(script: CaseScript, ms: number): number {
  const target = Math.round(10 * evalKeyframes(script.loadProfile, ms));
  return Math.min(target, ampsToDA(script.drive.currentLimitA));
}

export function initialDrive(script: CaseScript, ms: number): DriveState {
  return {
    mode: 'normal',
    stallSinceMs: null,
    currentDA: loadTargetDA(script, ms),
  };
}

/**
 * One drive step at time `ms`. `run` is the PLC run bit from the previous scan;
 * `speedRpm` is this tick's noise-free belt speed. The current at this tick uses
 * the mode from the previous tick; stall detection updates the mode for the next.
 */
export function stepDrive(
  prev: DriveState,
  run: boolean,
  speedRpm: number,
  ms: number,
  script: CaseScript,
): DriveState {
  const limitDA = ampsToDA(script.drive.currentLimitA);
  const slewDA = ampsToDA(script.drive.slewAPerScan);

  let currentDA = 0;
  if (run) {
    const target =
      prev.mode === 'current-limit' ? limitDA : loadTargetDA(script, ms);
    const delta = target - prev.currentDA;
    const step = Math.max(-slewDA, Math.min(slewDA, delta));
    currentDA = Math.min(prev.currentDA + step, limitDA);
  }

  let { mode, stallSinceMs } = prev;
  if (run && mode === 'normal') {
    if (speedRpm < script.drive.stallSpeedRpm) {
      stallSinceMs = stallSinceMs ?? ms;
      if (ms - stallSinceMs >= script.drive.stallConfirmMs) {
        mode = 'current-limit';
      }
    } else {
      stallSinceMs = null;
    }
  }
  return { mode, stallSinceMs, currentDA };
}
