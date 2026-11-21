import type { RegisterBlock } from '../modbus/frames';
import { ampsToDA } from '../plant/drive';
import type { PlantState } from '../plant/plant';
import type { CaseScript } from '../scenario/types';
import { i2tTripReached, stepI2t } from './i2t';
import { writeRegisters } from './registers';
import type { NoiseDraws } from './registers';
import {
  BIT_ESTOP,
  BIT_RUN,
  BIT_THERMAL_TRIP,
  BIT_TORQUE_WARNING,
  STATUS_HEALTHY,
  clearBit,
  hasBit,
  setBit,
} from './status';
import type { StatusBit } from './status';

export type AlarmText = 'TORQUE WARNING' | 'MOTOR OVERTEMP TRIP' | 'E-STOP';

export interface PlcState {
  status: number;
  /** ms at which the current has been continuously at or above the warning threshold. */
  torqueAboveSinceMs: number | null;
  /** Integer accumulator in dA^2 scan. */
  i2t: number;
  registers: RegisterBlock;
}

export type PlcEvent =
  | {
      type: 'bit';
      bit: StatusBit;
      value: 0 | 1;
      /** Status word after this change. */
      status: number;
      scanMs: number;
    }
  | { type: 'alarm'; text: AlarmText; scanMs: number };

/** PLC state before the first scan: healthy and running, registers noise-free. */
export function initialPlc(plant: PlantState): PlcState {
  return {
    status: STATUS_HEALTHY,
    torqueAboveSinceMs: null,
    i2t: 0,
    registers: writeRegisters(plant, STATUS_HEALTHY, [0, 0, 0, 0]),
  };
}

/**
 * One PLC scan. Interlock decisions use only the noise-free plant values
 * (current in integer dA); noise touches the register write alone.
 */
export function scanPlc(
  prev: PlcState,
  plant: PlantState,
  nowMs: number,
  script: CaseScript,
  noise: NoiseDraws,
): { next: PlcState; events: PlcEvent[] } {
  const events: PlcEvent[] = [];
  let status = prev.status;
  const currentDA = plant.currentDA;

  // 1. Torque warning with debounce. Latched and never acknowledged.
  const warnDA = ampsToDA(script.plc.torqueWarnA);
  let torqueAboveSinceMs: number | null = null;
  if (hasBit(status, BIT_RUN) && currentDA >= warnDA) {
    torqueAboveSinceMs = prev.torqueAboveSinceMs ?? nowMs;
    if (
      nowMs - torqueAboveSinceMs >= script.plc.torqueWarnDebounceMs &&
      !hasBit(status, BIT_TORQUE_WARNING)
    ) {
      status = setBit(status, BIT_TORQUE_WARNING);
      events.push({
        type: 'bit',
        bit: BIT_TORQUE_WARNING,
        value: 1,
        status,
        scanMs: nowMs,
      });
      events.push({ type: 'alarm', text: 'TORQUE WARNING', scanMs: nowMs });
    }
  }

  // 2. I2t thermal model trip: bit 2 + alarm, bit 3 + alarm, then run cleared.
  const i2t = stepI2t(prev.i2t, currentDA, script);
  if (i2tTripReached(i2t, script) && !hasBit(status, BIT_THERMAL_TRIP)) {
    status = setBit(status, BIT_THERMAL_TRIP);
    events.push({
      type: 'bit',
      bit: BIT_THERMAL_TRIP,
      value: 1,
      status,
      scanMs: nowMs,
    });
    events.push({ type: 'alarm', text: 'MOTOR OVERTEMP TRIP', scanMs: nowMs });
    status = setBit(status, BIT_ESTOP);
    events.push({
      type: 'bit',
      bit: BIT_ESTOP,
      value: 1,
      status,
      scanMs: nowMs,
    });
    events.push({ type: 'alarm', text: 'E-STOP', scanMs: nowMs });
    status = clearBit(status, BIT_RUN);
    events.push({
      type: 'bit',
      bit: BIT_RUN,
      value: 0,
      status,
      scanMs: nowMs,
    });
  }

  // 3. Register write (validates the status word).
  const registers = writeRegisters(plant, status, noise);
  return {
    next: { status, torqueAboveSinceMs, i2t, registers },
    events,
  };
}
