/** Every evidence-mapping, timing, safety and budget constant of the scene (design: Constants). */

/** Register range of 40003 (register-map.md). */
export const SPD_MAX_RAW = 1500;
/** Belt stripe tiles per second = SPD / 500; the stripe pitch is 0.5 m. */
export const BELT_RAW_PER_TILE_S = 500;
/** Copy of the Case 1 TMP band upper bound (D5); `src/scene` may not import `src/data`. */
export const TMP_IN_BAND_MAX = 670;
/** 118.0 °C, the trip temperature in case-1. */
export const TMP_FULL_SCALE = 1180;
/** Copy of the Case 1 VIB band upper bound (D5). */
export const VIB_IN_BAND_MAX = 240;
/** 10.00 mm/s RMS; the impact spike saturates. */
export const VIB_FULL_SCALE = 1000;
/** Largest frame shake, in internal pixels (5.3). */
export const SHAKE_MAX_PX = 2;

/** One beacon turn per 2 s (at least 1 s, 9.2). */
export const BEACON_PERIOD_MS = 2000;
/** The lit lamp level varies in [0.85, 1.0]. */
export const BEACON_SWEEP_DEPTH = 0.15;
/** Flicker schedule period. */
export const FLICKER_LOOP_MS = 7000;
/** Dip start and length in ms inside the loop. */
export const FLICKER_DIPS: readonly (readonly [number, number])[] = [
  [2000, 120],
  [5500, 120],
];
/** Overhead level during a dip is 1 - 0.18 = 0.82. */
export const FLICKER_DEPTH = 0.18;
/** Flicker depth per ghost level 0 to 3 (night-atmosphere 7.3); level 0 is FLICKER_DEPTH. */
export const GHOST_FLICKER_DEPTH = [FLICKER_DEPTH, 0.26, 0.36, 0.5] as const;
/** Cold-open camera drift amplitude in metres (at most 0.5 m per 10 s, 15.3). */
export const DRIFT_M = 0.25;
/** Cold-open camera drift period. */
export const DRIFT_PERIOD_MS = 20_000;

/** Minimum time between opposing transitions of one channel. */
export const GATE_MS = 1000;
/** Ramp for a full-scale change of the overhead lights; 0 under Reduced_Motion. */
export const LIGHTS_RAMP_MS = 300;
/** Ramp for a full-scale change of the beacon. */
export const BEACON_RAMP_MS = 150;
/** Ramp for a full-scale change of the motor glow. */
export const GLOW_RAMP_MS = 500;
/** In-place camera preset change (at most 1 s, 6.3); a cut under Reduced_Motion. */
export const CAMERA_MOVE_MS = 800;

/** Internal_Resolution height. */
export const INTERNAL_HEIGHT = 240;
/** Internal_Resolution width cap. */
export const MAX_INTERNAL_WIDTH = 640;

/** Frame-rate monitor: ignore the first 2000 ms (D7). */
export const FPS_WARMUP_MS = 2000;
/** Frame-rate monitor: measure over 5000 ms. */
export const FPS_WINDOW_MS = 5000;
/** Frame-rate monitor: below 24 fps the scene falls back. */
export const FPS_MIN = 24;
/** Frame-rate monitor: a gap longer than this resets the window. */
export const FPS_GAP_RESET_MS = 250;

/** Draw-call cap (10.2); the design target is at most 30. */
export const BUDGET_DRAW_CALLS = 60;
/** Triangle cap (10.2); the design target is at most 3000. */
export const BUDGET_TRIANGLES = 10_000;
/** Light cap (10.2). */
export const BUDGET_LIGHTS = 4;

/** Feature switches: turning one off cuts a Should behaviour and keeps every Must. */
export const FEATURES = {
  snap: true,
  flicker: true,
  coldOpenPreset: true,
  drift: true,
};
