import type { Bands, CaseScript } from '../../../sim/scenario/types';

/** Steady-state bands in raw register counts (case-1.md). */
export const CASE_1_BANDS: Bands = {
  CUR: [100, 140],
  TMP: [630, 670],
  SPD: [1150, 1250],
  VIB: [180, 240],
  STS: 1,
};

export const CASE_1_DEFAULT_SEED = 0x20261031;

export const CASE_1: CaseScript = {
  caseId: 'case-1',
  defaultSeed: CASE_1_DEFAULT_SEED,
  windowEndT: 900,
  trend: { startT: -28800, periodS: 60 },
  nominal: { speedRpm: 1200, currentA: 12, tempC: 65, vibMmS: 2.1 },
  speedProfile: [
    { ms: -28_800_000, value: 1200 },
    { ms: 370_000, value: 1200 },
    { ms: 378_000, value: 420 },
    { ms: 470_000, value: 420 },
    { ms: 480_000, value: 0 },
  ],
  loadProfile: [
    { ms: -28_800_000, value: 12.0 },
    { ms: 370_000, value: 12.0 },
    { ms: 380_000, value: 13.6 },
  ],
  vibProfile: [
    { ms: -28_800_000, value: 2.1 },
    { ms: 370_000, value: 2.1 },
    { ms: 370_500, value: 18.0 },
    { ms: 372_000, value: 6.5 },
    { ms: 470_000, value: 6.5 },
    { ms: 480_000, value: 4.0 },
  ],
  vibStoppedMmS: 0.3,
  drive: {
    currentLimitA: 39,
    slewAPerScan: 6,
    stallSpeedRpm: 600,
    stallConfirmMs: 3800,
  },
  thermal: {
    ambientC: 30,
    copperCoeffCPerA2: 0.0395,
    tauRunningS: 60,
    tauStoppedS: 300,
    deadTimeScans: 200,
  },
  plc: {
    torqueWarnA: 28,
    torqueWarnDebounceMs: 500,
    torqueWarnAck: 'never',
    i2tPickupA: 20,
    i2tTripA2Scan: 2_524_700,
  },
  noise: { CUR: 2, TMP: 1, SPD: 3, VIB: 6 },
  bands: CASE_1_BANDS,
};
