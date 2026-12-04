/**
 * Walk constants (night-atmosphere). Lengths in metres, angles in radians, time in seconds.
 * Where the design's starting value and the `dead-hour` port differ, the stricter one wins
 * (task 1.2): PLAYER_RADIUS 0.34, MAX_SPEED 2.2, PITCH_LIMIT 1.2.
 */

export const PLAYER_RADIUS = 0.34;
export const EYE_HEIGHT = 1.6;
export const MAX_SPEED = 2.2;
export const TURN_RATE = 1.8;
export const PITCH_LIMIT = 1.2;
export const MAX_DT = 0.05;
export const MAX_STEP = 0.25;
export const REACH = 1.5;
export const WALK_FOV = 70;

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The shed floor extent, copied from `art/blender/line3.manifest.json` (group `floor`). */
export const ROOM_BOUNDS: Bounds = { minX: -8, maxX: 8, minZ: -7, maxZ: 5 };

/** A clear floor position with a view of the belt and the bearing side (requirement 3.5). */
export const SPAWN = { x: 0, z: 2 } as const;
