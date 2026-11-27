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
    position: [7.9, 4.5, 4.3],
    target: [1.5, 1.5, -2.3],
    fov: 57,
  },
  'cold-open': {
    position: [-6.5, 2.2, 7.5],
    target: [4.5, 2.2, -4.0],
    fov: 58,
  },
} as const satisfies Record<string, CameraPose>;

/** Fog and clear colour, constant for the scene's lifetime. */
export const FOG = { color: 0x050607, near: 9, far: 30 } as const;
export const CLEAR_COLOR = 0x050607;

/** Camera clip planes. */
export const CAMERA_NEAR = 0.1;
export const CAMERA_FAR = 40;

/** Motor glow colour: amber, red share below 0.8, so not "saturated red" (9.1). */
export const MOTOR_AMBER = '#ff7a26';
/** Beacon lamp colour: amber too. */
export const BEACON_AMBER = '#ffaa22';
/** Selected marker colour (amber pyramid). */
export const MARKER_COLOR = '#ffb02e';
/** Focus outline colour (near white, box edges). */
export const OUTLINE_COLOR = '#e8f6ff';

/** Selectable parts keep albedo of at least this (linear luminance); walls and floor stay at or below the max. */
export const SELECTABLE_MIN_ALBEDO = 0.35;
export const BACKGROUND_MAX_ALBEDO = 0.08;
/** Emissive floor on selectable parts so they stay distinguishable with the lights out. */
export const SELECTABLE_EMISSIVE_FLOOR = 0.13;

/**
 * three's Lambert divides irradiance by pi. Point and spot intensities carry this gain so the design
 * numbers read as the intended brightness; ambient is left as designed.
 */
export const LIGHT_GAIN = Math.PI;

export const AMBIENT_BASE = 0.1;
export const AMBIENT_SWING = 0.3;
export const OVERHEAD_INTENSITY = 1.6;
export const OVERHEAD_AT: Vec3 = [-0.2, 4.0, 0];
export const BEACON_SPOT_INTENSITY = 2.5;
export const BEACON_SPOT_ANGLE = 0.35;
export const BEACON_SPOT_PENUMBRA = 0.4;
export const BEACON_AT: Vec3 = [5.2, 2.75, -4.5];
/** Lamp position: the beacon group origin, and the lamp's place in the scene. */
export const BEACON_LAMP_AT: Vec3 = [BEACON_AT[0], BEACON_AT[1] + 0.05, BEACON_AT[2]];
export const MOTOR_LIGHT_INTENSITY = 1.2;
export const MOTOR_LIGHT_DISTANCE = 2.5;
export const MOTOR_LIGHT_AT: Vec3 = [1.6, 1.3, -0.9];
export const BEACON_CONE_OPACITY = 0.35;

/** Belt stripe colours (sRGB). The other groups take their colours from the GLB vertices. */
export const COLORS = {
  beltDark: 0x4a5058,
  beltLight: 0xd2d6d0,
} as const;

