import type { Vec3 } from './look';
import type { Witness } from './model';

export interface PartSpec {
  /** Static_Text shown in the Witness_List button name. */
  label: string;
  hitBox: { center: Vec3; size: Vec3 };
  /** Where the selected marker (a downward pyramid) hovers. */
  markerAt: Vec3;
}

/** Table order of requirement 7.1; also the Witness_List order. */
export const PART_ORDER: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'logbook',
  'bearing',
  'day-shift',
  'night-watch',
];

/** The compiler rejects a missing witness (7.1). Small parts get enlarged proxies. */
export const WITNESS_PARTS: Record<Witness, PartSpec> = {
  drive: {
    label: 'drive cabinet',
    hitBox: { center: [3.1, 0.7, -1.4], size: [0.8, 1.5, 0.6] },
    markerAt: [3.1, 1.85, -1.4],
  },
  stator: {
    label: 'motor housing',
    hitBox: { center: [2.0, 0.9, -1.4], size: [0.8, 0.8, 1.0] },
    markerAt: [2.0, 1.55, -1.4],
  },
  belt: {
    label: 'conveyor belt',
    hitBox: { center: [-1.0, 0.9, 0.1], size: [6.2, 0.3, 1.0] },
    markerAt: [-1.0, 1.4, 0.1],
  },
  logbook: {
    label: 'PLC cabinet',
    hitBox: { center: [4.2, 1.0, -5.6], size: [0.8, 1.7, 0.6] },
    markerAt: [4.2, 2.2, -5.6],
  },
  bearing: {
    label: 'bearing housing',
    hitBox: { center: [2.0, 0.9, -0.65], size: [0.5, 0.6, 0.4] },
    markerAt: [2.0, 1.4, -0.65],
  },
  'day-shift': {
    label: 'wall note',
    hitBox: { center: [3.8, 1.6, -2.95], size: [0.6, 0.5, 0.2] },
    markerAt: [3.8, 2.1, -2.95],
  },
  'night-watch': {
    label: 'clipboard',
    hitBox: { center: [5.4, 0.85, -3.95], size: [0.6, 0.4, 0.5] },
    markerAt: [5.4, 1.35, -3.95],
  },
};
