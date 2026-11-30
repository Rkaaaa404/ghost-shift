/** mulberry32 with a pure, state-passing API. State is a uint32. */

export const MAX_SEED = 0xffffffff;

export interface PrngDraw {
  value: number;
  state: number;
}

export function assertValidSeed(seed: number): void {
  if (!Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) {
    throw new RangeError(
      `Seed must be an integer in [0, ${MAX_SEED}], got ${seed}`,
    );
  }
}

export function nextUint32(state: number): PrngDraw {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { value: (t ^ (t >>> 14)) >>> 0, state: next };
}

/** Integer in [lo, hi] using `value % (hi - lo + 1)`. */
export function nextIntInRange(
  state: number,
  lo: number,
  hi: number,
): PrngDraw {
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo > hi) {
    throw new RangeError(`Invalid range [${lo}, ${hi}]`);
  }
  const draw = nextUint32(state);
  return { value: lo + (draw.value % (hi - lo + 1)), state: draw.state };
}
