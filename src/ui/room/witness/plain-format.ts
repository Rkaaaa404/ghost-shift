import { formatValue } from '../../../engine';
import { copy } from '../../copy';
import { SIGNAL_AXES, bandStatus } from '../../panels/charts/axes';
import type { ChartCode } from '../../panels/charts/axes';

/** Puts a comma between thousands in the integer part: "1197" gives "1,197" (D19). */
function grouped(text: string): string {
  const [whole = '', fraction] = text.split('.');
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction === undefined ? withCommas : `${withCommas}.${fraction}`;
}

/** `formatValue` with a comma between thousands. */
export function plainValue(code: ChartCode, raw: number): string {
  return grouped(formatValue(code, raw));
}

/** "Normal: 1,150–1,250 rpm" from the fixed normal band of the signal. */
export function plainRange(code: ChartCode): string {
  const [lo, hi] = SIGNAL_AXES[code].band;
  return copy.machines.range(
    plainValue(code, lo),
    plainValue(code, hi),
    copy.unit[code],
  );
}

/** "Belt: 1,197 rpm, normal": the value with its band in words (9.2). */
export function plainReading(code: ChartCode, raw: number): string {
  const band = copy.band[bandStatus(raw, SIGNAL_AXES[code].band)];
  return copy.machines.reading(
    copy.machines.short[code],
    plainValue(code, raw),
    copy.unit[code],
    band,
  );
}
