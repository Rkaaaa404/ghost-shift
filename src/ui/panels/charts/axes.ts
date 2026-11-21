import { CASE_1_BANDS } from '../../../data/cases/case-1/scenario';

/** The four charted signals; STS is shown as bits, not as a line. */
export type ChartCode = 'CUR' | 'TMP' | 'SPD' | 'VIB';
export type TrendCode = 'VIB' | 'TMP';

export const CHART_CODES: readonly ChartCode[] = ['CUR', 'TMP', 'SPD', 'VIB'];
export const TREND_CODES: readonly TrendCode[] = ['VIB', 'TMP'];

export interface AxisTick {
  /** Raw register value of the tick. */
  raw: number;
  /** Static label in engineering units, for example "10 A". */
  label: string;
}

export interface AxisSpec {
  /** Axis range in raw register units. Fixed: never derived from the ledger (5.3). */
  lo: number;
  hi: number;
  ticks: readonly AxisTick[];
  /** Normal band in raw units (`CASE_1_BANDS`). */
  band: readonly [number, number];
}

function ticks(
  unit: string,
  pairs: readonly (readonly [number, number])[],
): readonly AxisTick[] {
  return pairs.map(([raw, shown]) => ({ raw, label: `${shown} ${unit}` }));
}

/** Fixed axis table for the signal charts (design: Charts). */
export const SIGNAL_AXES: Readonly<Record<ChartCode, AxisSpec>> = {
  CUR: {
    lo: 0,
    hi: 450,
    ticks: ticks('A', [
      [0, 0],
      [100, 10],
      [200, 20],
      [300, 30],
      [400, 40],
    ]),
    band: CASE_1_BANDS.CUR,
  },
  TMP: {
    lo: 400,
    hi: 1300,
    ticks: ticks('°C', [
      [500, 50],
      [750, 75],
      [1000, 100],
      [1250, 125],
    ]),
    band: CASE_1_BANDS.TMP,
  },
  SPD: {
    lo: 0,
    hi: 1500,
    ticks: ticks('rpm', [
      [0, 0],
      [500, 500],
      [1000, 1000],
      [1500, 1500],
    ]),
    band: CASE_1_BANDS.SPD,
  },
  VIB: {
    lo: 0,
    hi: 1600,
    ticks: ticks('mm/s', [
      [0, 0],
      [400, 4],
      [800, 8],
      [1200, 12],
      [1600, 16],
    ]),
    band: CASE_1_BANDS.VIB,
  },
};

/** Fixed axis table for the context trend charts. */
export const TREND_AXES: Readonly<Record<TrendCode, AxisSpec>> = {
  VIB: {
    lo: 100,
    hi: 300,
    ticks: ticks('mm/s', [
      [100, 1],
      [200, 2],
      [300, 3],
    ]),
    band: CASE_1_BANDS.VIB,
  },
  TMP: {
    lo: 550,
    hi: 750,
    ticks: ticks('°C', [
      [550, 55],
      [650, 65],
      [750, 75],
    ]),
    band: CASE_1_BANDS.TMP,
  },
};

/** Where a raw value sits against its band. */
export type BandStatus = 'below' | 'normal' | 'above';

export function bandStatus(
  raw: number,
  band: readonly [number, number],
): BandStatus {
  if (raw < band[0]) return 'below';
  if (raw > band[1]) return 'above';
  return 'normal';
}
