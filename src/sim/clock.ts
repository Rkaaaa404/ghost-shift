export const SCAN_MS = 100;
export const POLL_MS = 1000;
/** Wall-clock offset of t = 0 (01:50:00) in seconds since midnight. */
export const WINDOW_START_WALL_S = 6600;

const DAY_S = 86400;

/** Whole simulated seconds for a simulated millisecond time. */
export function msToT(ms: number): number {
  return Math.floor(ms / 1000);
}

function wallSeconds(t: number): number {
  const m = (WINDOW_START_WALL_S + t) % DAY_S;
  return m < 0 ? m + DAY_S : m;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function hhmmss(t: number): string {
  const w = wallSeconds(t);
  const h = Math.floor(w / 3600);
  const m = Math.floor((w % 3600) / 60);
  const s = w % 60;
  return `${pad2(h)}${pad2(m)}${pad2(s)}`;
}

export function hhmm(t: number): string {
  return hhmmss(t).slice(0, 4);
}
