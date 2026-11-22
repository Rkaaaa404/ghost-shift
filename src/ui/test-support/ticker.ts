import type { Ticker } from '../room/ticker';

/**
 * A ticker for tests under `vi.useFakeTimers()`: the clock is the faked
 * `Date.now`, and a frame is a 16 ms timer. It does not depend on whether
 * Vitest fakes `requestAnimationFrame` (D3).
 */
export function fakeTicker(): Ticker {
  return {
    now: () => Date.now(),
    request: (cb) => setTimeout(cb, 16) as unknown as number,
    cancel: (id) => {
      clearTimeout(id);
    },
  };
}
