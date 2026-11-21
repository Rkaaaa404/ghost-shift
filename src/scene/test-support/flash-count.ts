/**
 * WCAG-style flash counter for normalised luminance series (1 = that light's maximum).
 * Test code only: a shipped scene file may not import it (P11).
 *
 * A series is split into maximal monotone runs, ignoring wiggles under `MIN_AMPLITUDE`.
 * Runs with amplitude >= `MIN_AMPLITUDE` whose lower end is below `DARK_LEVEL` are kept,
 * and each one-second window has floor(kept runs / 2) flashes. The worst window is returned.
 */

export const MIN_AMPLITUDE = 0.1;
export const DARK_LEVEL = 0.8;

interface Run {
  from: number;
  to: number;
  endIndex: number;
}

const EPS = 1e-9;

/** Maximal monotone runs; a reversal needs at least MIN_AMPLITUDE against the current direction. */
export function monotoneRuns(series: readonly number[]): Run[] {
  const runs: Run[] = [];
  if (series.length === 0) return runs;
  let pivot = series[0] as number;
  let dir: -1 | 0 | 1 = 0;
  let ext = pivot;
  let extIdx = 0;
  for (let i = 1; i < series.length; i += 1) {
    const v = series[i] as number;
    if (dir === 0) {
      if (v - pivot >= MIN_AMPLITUDE - EPS) {
        dir = 1;
        ext = v;
        extIdx = i;
      } else if (pivot - v >= MIN_AMPLITUDE - EPS) {
        dir = -1;
        ext = v;
        extIdx = i;
      }
    } else if (dir === 1) {
      if (v > ext) {
        ext = v;
        extIdx = i;
      } else if (ext - v >= MIN_AMPLITUDE - EPS) {
        runs.push({ from: pivot, to: ext, endIndex: extIdx });
        pivot = ext;
        dir = -1;
        ext = v;
        extIdx = i;
      }
    } else if (v < ext) {
      ext = v;
      extIdx = i;
    } else if (v - ext >= MIN_AMPLITUDE - EPS) {
      runs.push({ from: pivot, to: ext, endIndex: extIdx });
      pivot = ext;
      dir = 1;
      ext = v;
      extIdx = i;
    }
  }
  if (dir !== 0) runs.push({ from: pivot, to: ext, endIndex: extIdx });
  return runs;
}

/** Worst one-second window of the series sampled at `sampleHz`. */
export function countFlashes(
  series: readonly number[],
  sampleHz: number,
): number {
  const kept = monotoneRuns(series).filter(
    (r) => Math.min(r.from, r.to) < DARK_LEVEL,
  );
  if (kept.length === 0) return 0;
  const window = Math.max(1, Math.round(sampleHz));
  let worst = 0;
  let lo = 0;
  for (let hi = 0; hi < kept.length; hi += 1) {
    const end = (kept[hi] as Run).endIndex;
    while (end - (kept[lo] as Run).endIndex >= window) lo += 1;
    worst = Math.max(worst, Math.floor((hi - lo + 1) / 2));
  }
  return worst;
}
