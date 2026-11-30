import type { Keyframe } from './types';

/**
 * Piecewise-linear value at integer `ms`. Held at the first value before the
 * first keyframe and at the last value after the last. Uses only + - * /.
 */
export function evalKeyframes(frames: readonly Keyframe[], ms: number): number {
  const first = frames[0];
  const last = frames[frames.length - 1];
  if (first === undefined || last === undefined) {
    throw new RangeError('evalKeyframes needs at least one keyframe');
  }
  if (ms <= first.ms) return first.value;
  if (ms >= last.ms) return last.value;
  for (let i = 1; i < frames.length; i++) {
    const b = frames[i] as Keyframe;
    if (ms === b.ms) return b.value;
    if (ms < b.ms) {
      const a = frames[i - 1] as Keyframe;
      return a.value + ((b.value - a.value) * (ms - a.ms)) / (b.ms - a.ms);
    }
  }
  return last.value;
}
