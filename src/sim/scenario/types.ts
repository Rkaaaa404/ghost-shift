import type { CaseId } from './case-id';

/** Linear between keyframes; held at the first value before and the last value after. */
export interface Keyframe {
  ms: number;
  value: number;
}

export type BandSignal = 'CUR' | 'TMP' | 'SPD' | 'VIB';

/** Steady-state bands in raw register counts, inclusive. STS is the healthy status word. */
export type Bands = Record<BandSignal, readonly [lo: number, hi: number]> & {
  STS: 1;
};

export interface CaseNote {
  /** 1-based, chronological. */
  n: number;
  /** Seconds relative to 01:50:00. */
  t: number;
  witness: 'day-shift' | 'night-watch';
  text: string;
}

export interface CaseScript {
  caseId: CaseId;
  defaultSeed: number;
  /** Last poll t (inclusive). */
  windowEndT: number;
  trend: { startT: number; periodS: number };
  nominal: {
    speedRpm: number;
    currentA: number;
    tempC: number;
    vibMmS: number;
  };
  /** Belt kinematics (the jam). */
  speedProfile: readonly Keyframe[];
  /** Normal-mode motor current target in A (load drag). */
  loadProfile: readonly Keyframe[];
  /** Vibration while running. */
  vibProfile: readonly Keyframe[];
  vibStoppedMmS: number;
  drive: {
    currentLimitA: number;
    slewAPerScan: number;
    stallSpeedRpm: number;
    stallConfirmMs: number;
  };
  thermal: {
    ambientC: number;
    copperCoeffCPerA2: number;
    tauRunningS: number;
    tauStoppedS: number;
    deadTimeScans: number;
  };
  plc: {
    torqueWarnA: number;
    torqueWarnDebounceMs: number;
    torqueWarnAck: 'never';
    i2tPickupA: number;
    i2tTripA2Scan: number;
  };
  /** Noise amplitude A in raw counts. */
  noise: { CUR: number; TMP: number; SPD: number; VIB: number };
  bands: Bands;
}
