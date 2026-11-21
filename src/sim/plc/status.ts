import { SimError } from '../errors';

export const BIT_RUN = 0;
export const BIT_TORQUE_WARNING = 1;
export const BIT_THERMAL_TRIP = 2;
export const BIT_ESTOP = 3;

export type StatusBit =
  | typeof BIT_RUN
  | typeof BIT_TORQUE_WARNING
  | typeof BIT_THERMAL_TRIP
  | typeof BIT_ESTOP;

/** Run bit only: line running, no faults. */
export const STATUS_HEALTHY = 1;

export function hasBit(status: number, bit: StatusBit): boolean {
  return (status & (1 << bit)) !== 0;
}

export function setBit(status: number, bit: StatusBit): number {
  return status | (1 << bit);
}

export function clearBit(status: number, bit: StatusBit): number {
  return status & ~(1 << bit);
}

/** Bits 4-15 are reserved and always 0 (register-map.md); anything else is a sim bug. */
export function assertStatusWord(status: number): void {
  if (!Number.isInteger(status) || status < 0 || (status & ~0xf) !== 0) {
    throw new SimError(
      `Invalid status word 0x${status.toString(16)}: reserved bits 4-15 must be 0`,
    );
  }
}
