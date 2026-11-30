import type { SignalCode, Witness } from '../sim';

/** Cache sort order. */
export const WITNESSES: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'logbook',
  'bearing',
  'day-shift',
  'night-watch',
];

export const WITNESS_NAMES: Readonly<Record<Witness, string>> = {
  drive: 'The Drive',
  stator: 'The Stator',
  belt: 'The Belt',
  logbook: 'The Logbook',
  bearing: 'The Bearing',
  'day-shift': 'The Day Shift',
  'night-watch': 'The Night Watch',
};

export const SIGNALS_BY_WITNESS: Readonly<
  Record<Witness, readonly SignalCode[]>
> = {
  drive: ['CUR'],
  stator: ['TMP'],
  belt: ['SPD'],
  logbook: ['STS'],
  bearing: ['VIB'],
  'day-shift': [],
  'night-watch': [],
};

/** Witnesses that are machines and speak in the first person. */
export const SENSOR_WITNESSES: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'logbook',
  'bearing',
];
