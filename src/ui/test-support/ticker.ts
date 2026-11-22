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

/** A ticker a test steps by hand: one `advance(ms)` runs the one pending frame at the new time. */
export interface ManualTicker {
  ticker: Ticker;
  /** Moves the clock forward and runs the pending frame, if any. Wrap it in `act`. */
  advance(ms: number): void;
}

export function manualTicker(): ManualTicker {
  let time = 0;
  let pending: (() => void) | null = null;
  return {
    ticker: {
      now: () => time,
      request: (cb) => {
        pending = cb;
        return 1;
      },
      cancel: () => {
        pending = null;
      },
    },
    advance(ms) {
      time += ms;
      const frame = pending;
      pending = null;
      frame?.();
    },
  };
}
