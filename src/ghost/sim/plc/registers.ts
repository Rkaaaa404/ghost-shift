import type { RegisterBlock } from '../modbus/frames';
import type { PlantState } from '../plant/plant';
import { assertStatusWord } from './status';

/** Raw register ceilings from register-map.md. */
export const REGISTER_MAX = {
  CUR: 600,
  TMP: 2000,
  SPD: 1500,
  VIB: 5000,
} as const;

/** One seeded noise draw per signal, in raw counts: CUR, TMP, SPD, VIB. */
export type NoiseDraws = readonly [
  cur: number,
  tmp: number,
  spd: number,
  vib: number,
];

function clamp(value: number, max: number): number {
  return Math.min(max, Math.max(0, value));
}

/** raw = clamp(raw0 + (raw0 === 0 ? 0 : noise), 0, max), where raw0 = round(value x scale). */
function toRaw(raw0: number, noise: number, max: number): number {
  return clamp(raw0 + (raw0 === 0 ? 0 : noise), max);
}

/**
 * Scales the noise-free plant values to raw registers and applies seeded noise.
 * Status is written without noise. All four draws are always taken by the caller.
 */
export function writeRegisters(
  plant: PlantState,
  status: number,
  noise: NoiseDraws,
): RegisterBlock {
  assertStatusWord(status);
  const cur = toRaw(Math.round(plant.currentDA), noise[0], REGISTER_MAX.CUR);
  const tmp = toRaw(Math.round(plant.tempC * 10), noise[1], REGISTER_MAX.TMP);
  const spd = toRaw(Math.round(plant.speedRpm), noise[2], REGISTER_MAX.SPD);
  const vib = toRaw(Math.round(plant.vibMmS * 100), noise[3], REGISTER_MAX.VIB);
  return [cur, tmp, spd, status, vib];
}
