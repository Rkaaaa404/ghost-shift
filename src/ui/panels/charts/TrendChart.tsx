import { memo, useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { formatValue } from '../../../engine';
import type { TrendEntry } from '../../../sim';
import { PinControl } from '../../components/PinControl';
import { copy } from '../../copy';
import type { LedgerIndex } from '../../data/ledger-index';
import { TREND_AXES } from './axes';
import type { TrendCode } from './axes';
import { BandLayer, ChartSvg, TickLayer } from './chart-parts';
import { trendPointAt } from './geometry';

interface TrendChartProps {
  code: TrendCode;
  index: LedgerIndex;
}

/** The step in points for a key, or null when the key does not move the focus. */
function pointStep(e: KeyboardEvent): number | null {
  const unit = e.shiftKey ? 10 : 1;
  switch (e.key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return -unit;
    case 'ArrowRight':
    case 'ArrowUp':
      return unit;
    case 'PageDown':
      return -60;
    case 'PageUp':
      return 60;
    default:
      return null;
  }
}

/**
 * Roving focus over the trend points so a keyboard player can pin any of them
 * (Should 24.6). One tab stop; the arrow keys move along the series and the
 * Pin control acts on the focused point. Trend points are context from before
 * the window, so nothing here depends on the cursor.
 */
function TrendPointPicker({
  entries,
  at,
  onMove,
  name,
}: {
  entries: readonly TrendEntry[];
  at: number;
  onMove: (i: number) => void;
  name: string;
}): React.JSX.Element | null {
  const helpId = useId();
  const entry = entries[at];
  if (entry === undefined) return null;
  const max = entries.length - 1;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    let next: number | null = null;
    if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = max;
    else {
      const step = pointStep(e);
      if (step !== null) next = at + step;
    }
    if (next === null) return;
    e.preventDefault();
    onMove(Math.min(max, Math.max(0, next)));
  }

  return (
    <div className="gs-trend-points">
      <div
        role="slider"
        tabIndex={0}
        aria-label={copy.trendPoint(name)}
        aria-describedby={helpId}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={at}
        aria-valuetext={`${entry.summary} (${entry.id})`}
        onKeyDown={onKeyDown}
      >
        <span className="gs-mono">{entry.id}</span> <span>{entry.summary}</span>
      </div>
      <PinControl id={entry.id} />
      <p id={helpId} className="gs-muted">
        {copy.trendPointHelp}
      </p>
    </div>
  );
}
/**
 * The 8-hour context trend (5.9). It is context from before the window, so it
 * is always fully visible, and it takes no cursor prop: a cursor change never
 * re-renders it (21.2).
 */
export const TrendChart = memo(function TrendChart({
  code,
  index,
}: TrendChartProps): React.JSX.Element {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const summaryId = `${baseId}-summary`;
  const axis = TREND_AXES[code];
  const series = index.trend[code];
  const { lowest, highest } = series;
  const [at, setAt] = useState(Math.max(0, series.entries.length - 1));
  const focused = series.entries[at];
  const focusedAt =
    focused === undefined
      ? null
      : trendPointAt(code, focused.raw, at, series.entries.length);

  return (
    <div className="gs-chart">
      <h3 id={titleId} className="gs-chart-title">
        {copy.trend[code]}
      </h3>
      <ChartSvg labelledBy={`${titleId} ${summaryId}`}>
        <BandLayer axis={axis} />
        <TickLayer axis={axis} />
        <polyline
          className={`gs-line gs-line-${code}`}
          points={series.points}
        />
        {focusedAt === null ? null : (
          <circle
            className="gs-trend-focus"
            cx={focusedAt.x}
            cy={focusedAt.y}
            r={4}
          />
        )}
      </ChartSvg>
      <TrendPointPicker
        entries={series.entries}
        at={at}
        onMove={setAt}
        name={copy.trend[code]}
      />
      <p id={summaryId} className="gs-readout gs-mono">
        {lowest === undefined || highest === undefined
          ? null
          : copy.trendSummary({
              lowest: { value: formatValue(code, lowest.raw), id: lowest.id },
              highest: {
                value: formatValue(code, highest.raw),
                id: highest.id,
              },
              unit: copy.unit[code],
              lo: formatValue(code, axis.band[0]),
              hi: formatValue(code, axis.band[1]),
            })}
      </p>
    </div>
  );
});
