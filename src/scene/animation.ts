import {
  BEACON_PERIOD_MS,
  BEACON_SWEEP_DEPTH,
  CAMERA_MOVE_MS,
  DRIFT_PERIOD_MS,
  FLICKER_DIPS,
  FLICKER_LOOP_MS,
} from './constants';
import { CAMERA_PRESETS, type CameraPose } from './look';
import { EVIDENCE_KEYS, type CameraPreset, type VisualParams } from './mapping';

/**
 * All functions are pure. `a` is Animation_Time in milliseconds (from `performance.now()` in the
 * frame callback); nothing here reads a clock, React, the DOM or a renderer.
 */

const TWO_PI = 2 * Math.PI;

function mod(x: number, m: number): number {
  const r = x % m;
  return r < 0 ? r + m : r;
}

export function advanceBelt(phase: number, rate: number, dtS: number): number {
  return mod(phase + rate * Math.min(Math.max(dtS, 0), 0.1), 1);
}

export function beaconAngle(a: number): number {
  return TWO_PI * (mod(a, BEACON_PERIOD_MS) / BEACON_PERIOD_MS);
}

/** A lit lamp stays in [0.85, 1.0] times `level`; it faces the camera at angle 0. */
export function beaconLampLevel(a: number, level: number): number {
  return (
    level * (1 - BEACON_SWEEP_DEPTH * (0.5 - 0.5 * Math.cos(beaconAngle(a))))
  );
}

/** `1 - depth` while the loop time is inside a dip, else 1. */
export function flickerFactor(a: number, depth: number): number {
  const t = mod(a, FLICKER_LOOP_MS);
  for (const [start, length] of FLICKER_DIPS) {
    if (t >= start && t < start + length) return 1 - depth;
  }
  return 1;
}

export interface ShakeOffset {
  x: number;
  y: number;
}

/** Whole internal pixels, each component within +-floor(px + 0.5). */
export function shakeOffset(a: number, px: number): ShakeOffset {
  if (!(px > 0)) return { x: 0, y: 0 };
  const s = a / 1000;
  const axis = (phase: number): number =>
    Math.round(
      px *
        (0.6 * Math.sin(TWO_PI * 5.3 * s) +
          0.4 * Math.sin(TWO_PI * 8.9 * s + phase)),
    ) || 0;
  return { x: axis(1.7), y: axis(0.4) };
}

export interface CameraMove {
  from: CameraPose;
  startMs: number;
}

function lerp3(
  p: readonly [number, number, number],
  q: readonly [number, number, number],
  e: number,
): [number, number, number] {
  return [
    p[0] + (q[0] - p[0]) * e,
    p[1] + (q[1] - p[1]) * e,
    p[2] + (q[2] - p[2]) * e,
  ];
}

/** Preset pose with drift added to x, blended from `move.from` over CAMERA_MOVE_MS. */
export function cameraPose(
  preset: CameraPreset,
  a: number,
  driftM: number,
  move: CameraMove | null,
): CameraPose {
  const base = CAMERA_PRESETS[preset];
  const drift = driftM * Math.sin((TWO_PI * a) / DRIFT_PERIOD_MS);
  const to: CameraPose = {
    position: [base.position[0] + drift, base.position[1], base.position[2]],
    target: base.target,
    fov: base.fov,
  };
  if (move === null) return to;
  const u = Math.min(1, Math.max(0, (a - move.startMs) / CAMERA_MOVE_MS));
  const e = 0.5 - 0.5 * Math.cos(Math.PI * u);
  return {
    position: lerp3(move.from.position, to.position, e),
    target: lerp3(move.from.target, to.target, e),
    fov: move.from.fov + (to.fov - move.from.fov) * e,
  };
}

export type EvidenceParams = Pick<VisualParams, (typeof EVIDENCE_KEYS)[number]>;

export interface FrameSample {
  /** Copy of the evidence-bearing params; never reads `a`. */
  evidence: EvidenceParams;
  beltPhase: number;
  beaconAngle: number;
  /** Lamp sweep factor in [0.85, 1]; 1 when the beacon is not turning. */
  lampSweep: number;
  /** Overhead multiplier, 1 or 1 - flickerDepth. */
  flicker: number;
  shake: ShakeOffset;
}

/** Copies exactly EVIDENCE_KEYS from the params (a pick, never a reference to the nested object). */
export function pickEvidence(params: VisualParams): EvidenceParams {
  const out: Record<string, unknown> = {};
  for (const key of EVIDENCE_KEYS) {
    out[key] = key === 'notes' ? { ...params.notes } : params[key];
  }
  return out as unknown as EvidenceParams;
}

export function sampleFrame(
  params: VisualParams,
  a: number,
  beltPhase: number,
): FrameSample {
  const spinning = params.beaconSpin > 0;
  return {
    evidence: pickEvidence(params),
    beltPhase,
    beaconAngle: spinning ? beaconAngle(a) : 0,
    lampSweep: spinning ? beaconLampLevel(a, 1) : 1,
    flicker: flickerFactor(a, params.flickerDepth),
    shake: shakeOffset(a, params.shakePx),
  };
}
