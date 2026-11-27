import type { Witness } from '../model';

/** Names of the merged draw groups, rows 1-21 of the design's scene-graph table. */
export const GEOMETRY_GROUPS = [
  'floor',
  'walls',
  'ceiling',
  'tubes',
  'conveyor',
  'belt',
  'encoder',
  'motor',
  'bearing',
  'drive',
  'booth',
  'plc',
  'desk',
  'clipboard',
  'clipboardInk',
  'wallNote',
  'noteInk',
  'beaconLamp',
  'beaconCones',
] as const;
export type GeometryGroup = (typeof GEOMETRY_GROUPS)[number];

/** Groups drawn with per-face vertex colour. `belt` uses a texture and `beaconCones` a basic material. */
export const VERTEX_COLOR_GROUPS: readonly GeometryGroup[] = GEOMETRY_GROUPS.filter(
  (g) => g !== 'belt' && g !== 'beaconCones',
);

/** The draw groups that make up each witness's machine (Layout_Envelope, witness mapping). */
export const WITNESS_GROUPS: Record<Witness, readonly GeometryGroup[]> = {
  drive: ['drive'],
  stator: ['motor'],
  belt: ['belt', 'encoder'],
  logbook: ['plc'],
  bearing: ['bearing'],
  'day-shift': ['wallNote', 'noteInk'],
  'night-watch': ['clipboard', 'clipboardInk'],
};
