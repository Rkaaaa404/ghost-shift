/** The only source of wall time in the UI (6.10). No clock value ever enters an action. */
export interface Ticker {
  /** Milliseconds on a monotonic clock. */
  now(): number;
  /** Calls `cb` once, on the next frame. Returns an id for `cancel`. */
  request(cb: () => void): number;
  cancel(id: number): void;
}

/**
 * The browser ticker: the document timeline for the time and
 * `requestAnimationFrame` for the frames. The timeline shares the time base of
 * the frame callbacks, so elapsed time is exact between frames.
 */
export function browserTicker(): Ticker {
  let lastFrame = 0;
  return {
    now: () => {
      const t = document.timeline.currentTime;
      return t === null || t === undefined ? lastFrame : Number(t);
    },
    request: (cb) =>
      requestAnimationFrame((ms) => {
        lastFrame = ms;
        cb();
      }),
    cancel: (id) => {
      cancelAnimationFrame(id);
    },
  };
}
