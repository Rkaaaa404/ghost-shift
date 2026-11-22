import { copy } from '../../copy';
import type { AxisSpec } from './axes';
import {
  PLOT_LEFT,
  PLOT_WIDTH,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  yOf,
} from './geometry';

/** The normal band: a fill, two dashed edge lines and the text "normal" (5.4). */
export function BandLayer({ axis }: { axis: AxisSpec }): React.JSX.Element {
  const top = yOf(axis.band[1], axis);
  const bottom = yOf(axis.band[0], axis);
  const right = PLOT_LEFT + PLOT_WIDTH;
  return (
    <g>
      <rect
        className="gs-band"
        x={PLOT_LEFT}
        y={top}
        width={PLOT_WIDTH}
        height={bottom - top}
      />
      <line
        className="gs-band-edge"
        x1={PLOT_LEFT}
        x2={right}
        y1={top}
        y2={top}
      />
      <line
        className="gs-band-edge"
        x1={PLOT_LEFT}
        x2={right}
        y1={bottom}
        y2={bottom}
      />
      <text
        className="gs-chart-text"
        x={right - 4}
        y={top + 12}
        textAnchor="end"
      >
        {copy.band.label}
      </text>
    </g>
  );
}

/** Fixed tick labels in engineering units, along the left edge. */
export function TickLayer({ axis }: { axis: AxisSpec }): React.JSX.Element {
  return (
    <g>
      {axis.ticks.map((tick) => (
        <text
          key={tick.raw}
          className="gs-chart-text"
          x={PLOT_LEFT + 2}
          y={yOf(tick.raw, axis) - 2}
        >
          {tick.label}
        </text>
      ))}
    </g>
  );
}

/**
 * Shared SVG frame with a fixed viewBox. Full charts scale uniformly. A
 * stretched frame fills its box horizontally whatever height the CSS gives it,
 * so the time mapping (x = 10 + t of 920) holds across the whole box width.
 */
export function ChartSvg({
  labelledBy,
  children,
  pointer,
  stretch = false,
}: {
  labelledBy: string;
  children: React.ReactNode;
  /** Fill the box width and height (preserveAspectRatio none), for Sparklines. */
  stretch?: boolean;
  /** Mouse handlers for the hover and click shortcuts (Should 24.1). */
  pointer?: Pick<
    React.SVGProps<SVGSVGElement>,
    'onMouseMove' | 'onMouseLeave' | 'onClick'
  >;
}): React.JSX.Element {
  return (
    <svg
      className="gs-chart-svg"
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      preserveAspectRatio={stretch ? 'none' : undefined}
      role="img"
      aria-labelledby={labelledBy}
      {...pointer}
    >
      {children}
    </svg>
  );
}
