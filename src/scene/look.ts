/** Non-evidence tuning: layout, colours, lights, fog. Nothing here carries evidence. */

export type Vec3 = readonly [number, number, number];

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  fov: number;
}

/** Fixed viewpoints only (design: Cameras). */
export const CAMERA_PRESETS = {
  investigation: {
    position: [-1.2, 3.4, 6.2],
    target: [1.2, 1.0, -1.8],
    fov: 50,
  },
  'cold-open': {
    position: [-6.5, 2.2, 7.5],
    target: [4.5, 2.2, -4.0],
    fov: 58,
  },
} as const satisfies Record<string, CameraPose>;
