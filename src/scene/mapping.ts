import {
  BELT_RAW_PER_TILE_S,
  DRIFT_M,
  FEATURES,
  GHOST_FLICKER_DEPTH,
  SHAKE_MAX_PX,
  SPD_MAX_RAW,
  TMP_FULL_SCALE,
  TMP_IN_BAND_MAX,
  VIB_FULL_SCALE,
  VIB_IN_BAND_MAX,
} from './constants';
import type { AlarmLevel, SceneViewModel, Witness } from './model';

export type CameraPreset = 'investigation' | 'cold-open';

export interface VisualParams {
  // evidence-bearing (EVIDENCE_KEYS)
  /** Belt stripe tiles per second, [0, 3]. */
  beltUvRate: number;
  /** Motor glow, [0, 1]. */
  glow: number;
  /** Frame shake in internal pixels, [0, 2]. */
  shakePx: number;
  beaconLit: boolean;
  lightsOn: boolean;
  notes: { dayShift: 'written' | 'blank'; nightWatch: 'written' | 'blank' };
  selectedPart: Witness | null;
  // presentation
  selectable: boolean;
  camera: CameraPreset;
  // motion fields (all zero if and only if not animating)
  /** Beacon spin in rad/s, 0 or pi. */
  beaconSpin: number;
  /** 0 or the flicker depth of the ghost level (GHOST_FLICKER_DEPTH). */
  flickerDepth: number;
  /** 0 or DRIFT_M. */
  driftM: number;
  reducedMotion: boolean;
  animating: boolean;
}

/** The params that carry evidence; the animator copies exactly these. */
export const EVIDENCE_KEYS = [
  'beltUvRate',
  'glow',
  'shakePx',
  'beaconLit',
  'lightsOn',
  'notes',
  'selectedPart',
] as const satisfies readonly (keyof VisualParams)[];

const WITNESS_IDS: readonly string[] = [
  'drive',
  'stator',
  'belt',
  'logbook',
  'bearing',
  'day-shift',
  'night-watch',
];

export function isWitness(value: unknown): value is Witness {
  return typeof value === 'string' && WITNESS_IDS.includes(value);
}

/** Missing and NaN readings count as 0; the infinities pass through and are clamped. */
function num(x: number | null): number {
  return x === null || Number.isNaN(x) ? 0 : x;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

function ramp(x: number | null, lo: number, hi: number): number {
  return clamp((num(x) - lo) / (hi - lo), 0, 1);
}

function noteState(
  model: SceneViewModel,
  witness: Witness,
): 'written' | 'blank' {
  const entry = model.witnesses.find((w) => w.witness === witness);
  return entry !== undefined && entry.silent === false ? 'written' : 'blank';
}

/** Pure: reads only `model`, allocates a fresh object, uses no clock. */
export function toVisualParams(
  model: SceneViewModel,
  alarmLevel: AlarmLevel = 0,
): VisualParams {
  const rm = model.reducedMotion === true;
  const inv = model.phase === 'investigation';
  const beaconLit = model.beaconOn === true;
  const lightsOn = model.lightsOn === true;
  const camera: CameraPreset =
    !inv && FEATURES.coldOpenPreset ? 'cold-open' : 'investigation';

  const beltUvRate = rm
    ? 0
    : clamp(num(model.raw.SPD), 0, SPD_MAX_RAW) / BELT_RAW_PER_TILE_S;
  const shakePx = rm
    ? 0
    : SHAKE_MAX_PX * ramp(model.raw.VIB, VIB_IN_BAND_MAX, VIB_FULL_SCALE);
  const beaconSpin = beaconLit && !rm ? Math.PI : 0;
  const flickerDepth =
    lightsOn && !rm && FEATURES.flicker ? GHOST_FLICKER_DEPTH[alarmLevel] : 0;
  const driftM = camera === 'cold-open' && !rm && FEATURES.drift ? DRIFT_M : 0;

  return {
    beltUvRate,
    glow: ramp(model.raw.TMP, TMP_IN_BAND_MAX, TMP_FULL_SCALE),
    shakePx,
    beaconLit,
    lightsOn,
    notes: {
      dayShift: noteState(model, 'day-shift'),
      nightWatch: noteState(model, 'night-watch'),
    },
    selectedPart:
      inv && isWitness(model.selectedWitness) ? model.selectedWitness : null,
    selectable: inv,
    camera,
    beaconSpin,
    flickerDepth,
    driftM,
    reducedMotion: rm,
    animating:
      beltUvRate > 0 ||
      shakePx > 0 ||
      beaconSpin > 0 ||
      flickerDepth > 0 ||
      driftM > 0,
  };
}
