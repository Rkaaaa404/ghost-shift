import { ampsToDA } from '../plant/drive';
import type { CaseScript } from '../scenario/types';

/** The script trip limit is in A^2 scan; the accumulator counts dA^2 scan (0.01 A^2 scan). */
const DA2_PER_A2 = 100;

/** pickup^2 in dA^2 (40 000 for a 20 A pickup). */
export function pickupSquaredDA2(script: CaseScript): number {
  const pickupDA = ampsToDA(script.plc.i2tPickupA);
  return pickupDA * pickupDA;
}

export function tripLimitDA2(script: CaseScript): number {
  return script.plc.i2tTripA2Scan * DA2_PER_A2;
}

/** i2t = max(0, i2t + i^2 - pickup^2), all integers. */
export function stepI2t(
  acc: number,
  currentDA: number,
  script: CaseScript,
): number {
  return Math.max(0, acc + currentDA * currentDA - pickupSquaredDA2(script));
}

export function i2tTripReached(acc: number, script: CaseScript): boolean {
  return acc >= tripLimitDA2(script);
}
