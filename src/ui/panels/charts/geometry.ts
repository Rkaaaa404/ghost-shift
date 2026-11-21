import type { SampleEntry, TrendEntry } from '../../../sim';
import { WINDOW_END_T } from '../../constants';
import { SIGNAL_AXES, TREND_AXES } from './axes';
import type { AxisSpec, ChartCode, TrendCode } from './axes';

/** Plot area of the 920 x 160 viewBox: x = 10 + t, y from 10 (top) to 150 (bottom). */
export const PLOT_LEFT = 10;
export const PLOT_TOP = 10;
export const PLOT_BOTTOM = 150;
export const PLOT_HEIGHT = PLOT_BOTTOM - PLOT_TOP;
export const PLOT_WIDTH = WINDOW_END_T;
export const VIEW_WIDTH = 920;
export const VIEW_HEIGHT = 160;

export type MarkerDirection = 'above' | 'below';

/** Per-second drawing data for one chart. Index = t in 0..900. */
export interface ChartGeometry {
  /** `"x,y"` per second (empty when the sample is missing). */
  readonly pts: readonly string[];
  /** Up-triangle path fragment for a sample above its band, else `''`. */
  readonly above: readonly string[];
  /** Down-triangle path fragment for a sample below its band, else `''`. */
  readonly below: readonly string[];
}

const round1 = (v: number): number => Math.round(v * 10) / 10;

/** Y coordinate for a raw value; a value outside the axis is clamped. */
export function yOf(raw: number, axis: AxisSpec): number {
  const clamped = Math.min(axis.hi, Math.max(axis.lo, raw));
  return round1(
    PLOT_BOTTOM - (PLOT_HEIGHT * (clamped - axis.lo)) / (axis.hi - axis.lo),
  );
}

/** X coordinate for a second in the window. */
export const xOf = (t: number): number => PLOT_LEFT + t;

/**
 * The second under a pointer: `clientX` against the on-screen box of the SVG,
 * mapped through the viewBox. Null when the box has no width or the pointer
 * is outside the plot.
 */
export function timeAtPointer(
  clientX: number,
  box: { left: number; width: number },
): number | null {
  if (!(box.width > 0) || !Number.isFinite(clientX)) return null;
  const x = ((clientX - box.left) / box.width) * VIEW_WIDTH;
  const t = Math.round(x - PLOT_LEFT);
  return t < 0 || t > WINDOW_END_T ? null : t;
}

/** Builds the per-second geometry from the samples of one signal. */
export function buildChartGeometry(
  code: ChartCode,
  samples: readonly (SampleEntry | undefined)[],
): ChartGeometry {
  const axis = SIGNAL_AXES[code];
  const [lo, hi] = axis.band;
  const pts: string[] = [];
  const above: string[] = [];
  const below: string[] = [];
  for (let t = 0; t <= WINDOW_END_T; t++) {
    const s = samples[t];
    if (s === undefined) {
      pts.push('');
      above.push('');
      below.push('');
      continue;
    }
    const x = xOf(t);
    const y = yOf(s.raw, axis);
    pts.push(`${x},${y}`);
    above.push(s.raw > hi ? `M${x} ${round1(y - 4)}l3 5h-6z` : '');
    below.push(s.raw < lo ? `M${x} ${round1(y + 4)}l3 -5h-6z` : '');
  }
  return Object.freeze({
    pts: Object.freeze(pts),
    above: Object.freeze(above),
    below: Object.freeze(below),
  });
}

/** `points` attribute of a polyline for the samples with t <= c. */
export function joinPoints(geometry: ChartGeometry, c: number): string {
  return geometry.pts
    .slice(0, c + 1)
    .filter((p) => p !== '')
    .join(' ');
}

/** `d` attribute of the marker path for the samples with t <= c. */
export function joinMarkers(
  geometry: ChartGeometry,
  dir: MarkerDirection,
  c: number,
): string {
  return geometry[dir].slice(0, c + 1).join('');
}

/** Plot position of trend entry `i` of `count`, matching `trendPoints`. */
export function trendPointAt(
  code: TrendCode,
  raw: number,
  i: number,
  count: number,
): { x: number; y: number } {
  const last = Math.max(1, count - 1);
  return {
    x: round1(PLOT_LEFT + (PLOT_WIDTH * i) / last),
    y: yOf(raw, TREND_AXES[code]),
  };
}

/** Polyline points for the whole trend series: entries spread evenly across the plot width. */
export function trendPoints(
  code: TrendCode,
  entries: readonly TrendEntry[],
): string {
  const axis = TREND_AXES[code];
  const last = Math.max(1, entries.length - 1);
  return entries
    .map((e, i) => {
      const x = round1(PLOT_LEFT + (PLOT_WIDTH * i) / last);
      return `${x},${yOf(e.raw, axis)}`;
    })
    .join(' ');
}
