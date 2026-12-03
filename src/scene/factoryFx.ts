import { nextUint32 } from "../ghost/sim/prng";

/** Pure, WebGL-free helpers for the Line 3 mist field and rotating warning beacon. */

export const MIST_COUNT = 160;
export const MIST_MAX_COUNT = 200;
export const MIST_BOUNDS = {
  minX: -22.9,
  maxX: -12.4,
  minY: 0.05,
  maxY: 0.85,
  minZ: -5.5,
  maxZ: 4.8,
} as const;

export type MistBounds = typeof MIST_BOUNDS;

export interface MistField {
  count: number;
  positions: Float32Array;
  baseY: Float32Array;
  vx: Float32Array;
  vz: Float32Array;
  phase: Float32Array;
}

const MAX_STEP_DT = 0.05;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function createMistField(
  count: number,
  seed: number,
  b: MistBounds,
): MistField {
  const n = Number.isFinite(count)
    ? Math.min(MIST_MAX_COUNT, Math.max(0, Math.floor(count)))
    : 0;
  const positions = new Float32Array(n * 3);
  const baseY = new Float32Array(n);
  const vx = new Float32Array(n);
  const vz = new Float32Array(n);
  const phase = new Float32Array(n);

  let state = seed >>> 0;
  const rand = (): number => {
    const d = nextUint32(state);
    state = d.state;
    return d.value / 2 ** 32;
  };

  for (let i = 0; i < n; i++) {
    const x = b.minX + (b.maxX - b.minX) * rand();
    const z = b.minZ + (b.maxZ - b.minZ) * rand();
    const u = rand();
    baseY[i] = b.minY + (b.maxY - b.minY - 0.15) * u * u;
    vx[i] = 0.05 + 0.09 * rand();
    vz[i] = -0.03 + 0.06 * rand();
    phase[i] = Math.PI * 2 * rand();
    positions[i * 3] = x;
    positions[i * 3 + 1] = baseY[i];
    positions[i * 3 + 2] = z;
  }

  return { count: n, positions, baseY, vx, vz, phase };
}

export function stepMist(
  f: MistField,
  dt: number,
  timeSec: number,
  b: MistBounds,
): void {
  const step = Number.isFinite(dt) ? clamp(dt, 0, MAX_STEP_DT) : 0;
  const t = Number.isFinite(timeSec) ? timeSec : 0;
  for (let i = 0; i < f.count; i++) {
    const o = i * 3;
    let x = f.positions[o] + f.vx[i] * step;
    if (x > b.maxX) x = b.minX + (x - b.maxX);
    f.positions[o] = clamp(x, b.minX, b.maxX);

    let z = f.positions[o + 2] + f.vz[i] * step;
    if (z > b.maxZ) {
      z = b.maxZ - (z - b.maxZ);
      f.vz[i] = -Math.abs(f.vz[i]);
    } else if (z < b.minZ) {
      z = b.minZ + (b.minZ - z);
      f.vz[i] = Math.abs(f.vz[i]);
    }
    f.positions[o + 2] = clamp(z, b.minZ, b.maxZ);

    f.positions[o + 1] = clamp(
      f.baseY[i] + 0.06 * Math.sin(0.6 * t + f.phase[i]),
      b.minY,
      b.maxY,
    );
  }
}

export function mistOpacityFor(o: {
  blackout: boolean;
  breakerRestored: boolean;
}): number {
  if (o.breakerRestored) return 0.1;
  if (o.blackout) return 0.2;
  return 0.14;
}

export type BeaconMode = "off" | "idle" | "alarm";

export interface BeaconState {
  mode: BeaconMode;
  color: number;
  revPerSec: number;
  coneOpacity: number;
  haloOpacity: number;
  spotIntensity: number;
}

export function beaconStateFor(o: {
  motorHot: boolean;
  blackout: boolean;
  breakerRestored: boolean;
  scadaSolved: boolean;
}): BeaconState {
  if (o.scadaSolved) {
    return {
      mode: "off",
      color: 0x451a03,
      revPerSec: 0,
      coneOpacity: 0,
      haloOpacity: 0,
      spotIntensity: 0,
    };
  }
  if (o.motorHot || (o.blackout && !o.breakerRestored)) {
    return {
      mode: "alarm",
      color: 0xdc2626,
      revPerSec: 0.75,
      coneOpacity: 0.16,
      haloOpacity: 0.85,
      spotIntensity: 7,
    };
  }
  return {
    mode: "idle",
    color: 0xf59e0b,
    revPerSec: 0.5,
    coneOpacity: 0.1,
    haloOpacity: 0.55,
    spotIntensity: 4,
  };
}
