/** Warm-up before measuring, then the measurement window, in milliseconds. */
export const FPS_WARMUP_MS = 2000;
export const FPS_WINDOW_MS = 5000;
/** A gap this long between frames means the loop was paused or throttled. */
export const FPS_GAP_MS = 250;
/** Below this mean rate over the window the scene is too slow. */
export const FPS_MIN = 24;

export type FpsResult = 'ok' | 'measuring' | 'too-slow';

export interface FpsState {
  /** Time of the first frame of the current warm-up, or null before any frame. */
  warmStart: number | null;
  /** Time the measurement window opened, or null while warming up. */
  measureStart: number | null;
  frames: number;
  last: number | null;
  /** The one verdict of this mount, once reached. */
  verdict: 'ok' | 'too-slow' | null;
}

export function initFps(): FpsState {
  return {
    warmStart: null,
    measureStart: null,
    frames: 0,
    last: null,
    verdict: null,
  };
}

/** Back to warm-up; a verdict already reached is kept (one per mount). */
export function pauseFps(state: FpsState): FpsState {
  return { ...initFps(), verdict: state.verdict };
}

export function stepFps(
  state: FpsState,
  nowMs: number,
): { state: FpsState; result: FpsResult } {
  if (state.verdict !== null) return { state, result: state.verdict };
  let s = state;
  if (s.last !== null && nowMs - s.last > FPS_GAP_MS) s = initFps();
  if (s.warmStart === null) {
    return {
      state: { ...s, warmStart: nowMs, last: nowMs },
      result: 'measuring',
    };
  }
  if (s.measureStart === null) {
    if (nowMs - s.warmStart < FPS_WARMUP_MS) {
      return { state: { ...s, last: nowMs }, result: 'measuring' };
    }
    return {
      state: { ...s, measureStart: nowMs, frames: 0, last: nowMs },
      result: 'measuring',
    };
  }
  const frames = s.frames + 1;
  const elapsed = nowMs - s.measureStart;
  if (elapsed < FPS_WINDOW_MS) {
    return { state: { ...s, frames, last: nowMs }, result: 'measuring' };
  }
  const verdict = frames / (elapsed / 1000) < FPS_MIN ? 'too-slow' : 'ok';
  return { state: { ...s, frames, last: nowMs, verdict }, result: verdict };
}
