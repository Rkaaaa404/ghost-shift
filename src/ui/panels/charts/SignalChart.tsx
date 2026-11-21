import { memo, useId, useState } from 'react';
import { formatValue, wallClock } from '../../../engine';
import { PinControl } from '../../components/PinControl';
import { copy } from '../../copy';
import type { LedgerIndex } from '../../data/ledger-index';
import { useDispatch } from '../../state/context';
import { SIGNAL_AXES, bandStatus } from './axes';
import type { ChartCode } from './axes';
import { BandLayer, ChartSvg, TickLayer } from './chart-parts';
import { PLOT_BOTTOM, PLOT_TOP, timeAtPointer, xOf } from './geometry';

interface SignalChartProps {
  code: ChartCode;
  cursor: number;
  index: LedgerIndex;
}

/** "EV-ALM-2" is labelled "ALM-2". */
const alarmLabel = (id: string): string => id.replace(/^EV-/, '');

/**
 * One signal against its fixed axis and normal band, drawn only up to the
 * cursor (5.1, 5.2, 5.4 to 5.8). Every drawn coordinate comes from the
 * c-bounded index accessors, so nothing later than the cursor reaches the DOM.
 */
export const SignalChart = memo(function SignalChart({
  code,
  cursor,
  index,
}: SignalChartProps): React.JSX.Element {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const readoutId = `${baseId}-readout`;
  const axis = SIGNAL_AXES[code];
  const sample = index.sampleAt(code, cursor);
  const dispatch = useDispatch();
  const [pointerT, setPointerT] = useState<number | null>(null);
  // Only a second at or before the cursor has a sample to show (Should 24.1).
  const hovered =
    pointerT === null || pointerT > cursor
      ? undefined
      : index.sampleAt(code, pointerT);

  // Alarms with the same t share one line and one label.
  const alarmGroups = new Map<number, string[]>();
  for (const a of index.alarmsUpTo(cursor)) {
    const group = alarmGroups.get(a.t) ?? [];
    group.push(alarmLabel(a.id));
    alarmGroups.set(a.t, group);
  }

  const status =
    sample === undefined ? null : bandStatus(sample.raw, axis.band);

  return (
    <div className="gs-chart">
      <h3 id={titleId} className="gs-chart-title">
        {copy.chart[code]}
      </h3>
      <ChartSvg
        labelledBy={`${titleId} ${readoutId}`}
        pointer={{
          onMouseMove: (e) =>
            setPointerT(
              timeAtPointer(e.clientX, e.currentTarget.getBoundingClientRect()),
            ),
          onMouseLeave: () => setPointerT(null),
          onClick: () => {
            if (hovered !== undefined) {
              dispatch({ type: 'detailOpened', id: hovered.id });
            }
          },
        }}
      >
        <BandLayer axis={axis} />
        <TickLayer axis={axis} />
        <polyline
          className={`gs-line gs-line-${code}`}
          points={index.linePoints(code, cursor)}
        />
        <path className="gs-marker" d={index.markers(code, 'above', cursor)} />
        <path className="gs-marker" d={index.markers(code, 'below', cursor)} />
        {[...alarmGroups].map(([t, labels]) => (
          <g key={t}>
            <line
              className="gs-alarm-line"
              x1={xOf(t)}
              x2={xOf(t)}
              y1={PLOT_TOP}
              y2={PLOT_BOTTOM}
            />
            <text className="gs-alarm-text" x={xOf(t) + 3} y={PLOT_TOP + 10}>
              {labels.join(', ')}
            </text>
          </g>
        ))}
        {hovered === undefined ? null : (
          <line
            className="gs-hover-line"
            x1={xOf(hovered.t)}
            x2={xOf(hovered.t)}
            y1={PLOT_TOP}
            y2={PLOT_BOTTOM}
          />
        )}
        <line
          className="gs-cursor-line"
          x1={xOf(cursor)}
          x2={xOf(cursor)}
          y1={PLOT_TOP}
          y2={PLOT_BOTTOM}
        />
      </ChartSvg>
      {hovered === undefined ? null : (
        <p className="gs-hover-readout gs-mono">
          {copy.hoverReadout(
            wallClock(hovered.t),
            formatValue(code, hovered.raw),
            copy.unit[code],
            hovered.id,
          )}
        </p>
      )}
      <div className="gs-readout-row">
        {sample === undefined || status === null ? null : (
          <>
            <p id={readoutId} className="gs-readout gs-mono">
              {copy.readout(
                formatValue(code, sample.raw),
                copy.unit[code],
                copy.band[status],
                sample.id,
              )}
            </p>
            <span className="gs-muted gs-mono">{wallClock(sample.t)}</span>
            <PinControl id={sample.id} />
          </>
        )}
      </div>
    </div>
  );
});
