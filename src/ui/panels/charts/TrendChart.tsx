import { memo, useId } from 'react';
import { formatValue } from '../../../engine';
import { copy } from '../../copy';
import type { LedgerIndex } from '../../data/ledger-index';
import { TREND_AXES } from './axes';
import type { TrendCode } from './axes';
import { BandLayer, ChartSvg, TickLayer } from './chart-parts';

interface TrendChartProps {
  code: TrendCode;
  index: LedgerIndex;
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
      </ChartSvg>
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
