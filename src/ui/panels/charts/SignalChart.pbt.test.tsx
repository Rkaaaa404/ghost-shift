import { fireEvent, render } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../../constants';
import { CaseDataContext, DispatchContext } from '../../state/context';
import { caseDataFor } from '../../test-support/arbitraries';
import { defaultLedger, truncated } from '../../test-support/ledgers';
import { CHART_CODES } from './axes';
import type { ChartCode } from './axes';
import { SignalChart } from './SignalChart';

const full = caseDataFor();

const normalise = (html: string): string =>
  html.replace(/_r_[0-9a-z]+_/g, 'ID');

type Mode = 'full' | 'sparkline';

/** Each render mode has its own weighted arbitrary, and the tests count them. */
const modeArb: fc.Arbitrary<Mode> = fc.oneof(
  { weight: 1, arbitrary: fc.constant<Mode>('full') },
  { weight: 1, arbitrary: fc.constant<Mode>('sparkline') },
);

function renderChart(
  data: typeof full,
  code: ChartCode,
  c: number,
  mode: Mode = 'full',
): { html: string; svg: SVGSVGElement; unmount: () => void } {
  const out = render(
    <DispatchContext.Provider value={() => undefined}>
      <CaseDataContext.Provider value={data}>
        <SignalChart code={code} cursor={c} index={data.index} variant={mode} />
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  const svg = out.container.querySelector('svg');
  if (svg === null) throw new Error('no svg');
  return {
    html: normalise(out.container.outerHTML),
    svg,
    unmount: out.unmount,
  };
}

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);
const codeArb = fc.constantFrom(...CHART_CODES);

/** x of every `M x y` anchor in a path `d`. */
const markerXs = (d: string): number[] =>
  [...d.matchAll(/M(-?[\d.]+) /g)].map((m) => Number(m[1]));

function layerHtml(svg: SVGSVGElement, mode: Mode): string {
  // The band and tick layers are the first two groups of the SVG; a sparkline has the band only.
  return [...svg.querySelectorAll(':scope > g')]
    .slice(0, mode === 'full' ? 2 : 1)
    .map((g) => g.outerHTML)
    .join('');
}

describe('P9: chart no-future', () => {
  it('draws no point, marker or alarm line later than the cursor', () => {
    const seen = { full: 0, sparkline: 0 };
    fc.assert(
      fc.property(codeArb, cursorArb, modeArb, (code, c, mode) => {
        seen[mode] += 1;
        const { svg, unmount } = renderChart(full, code, c, mode);
        try {
          const points = (
            svg.querySelector('polyline')?.getAttribute('points') ?? ''
          )
            .split(' ')
            .filter((p) => p !== '');
          expect(points).toHaveLength(c + 1);
          for (const p of points) {
            expect(Number(p.split(',')[0])).toBeLessThanOrEqual(10 + c);
          }
          for (const path of svg.querySelectorAll('path.gs-marker')) {
            for (const x of markerXs(path.getAttribute('d') ?? '')) {
              expect(x).toBeLessThanOrEqual(10 + c);
            }
          }
          const alarmLines = [...svg.querySelectorAll('line.gs-alarm-line')];
          const expectedAlarms = new Set(
            full.index.alarmsUpTo(c).map((a) => a.t),
          );
          expect(alarmLines).toHaveLength(expectedAlarms.size);
          for (const line of alarmLines) {
            expect(Number(line.getAttribute('x1'))).toBeLessThanOrEqual(10 + c);
          }
        } finally {
          unmount();
        }
      }),
      {
        numRuns: 100,
        examples: BOUNDARY_CURSORS.map(
          (c) =>
            ['SPD' as ChartCode, c, 'full' as Mode] as [
              ChartCode,
              number,
              Mode,
            ],
        ),
      },
    );
    expect(seen.full).toBeGreaterThan(10);
    expect(seen.sparkline).toBeGreaterThan(10);
  }, 60_000);

  it('renders the same from the full ledger and from the ledger truncated at the cursor', () => {
    const seen = { full: 0, sparkline: 0 };
    fc.assert(
      fc.property(codeArb, cursorArb, modeArb, (code, c, mode) => {
        seen[mode] += 1;
        const cut = caseDataFor(truncated(defaultLedger(), c));
        const a = renderChart(full, code, c, mode);
        const b = renderChart(cut, code, c, mode);
        try {
          expect(b.html).toBe(a.html);
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      { numRuns: 100 },
    );
    expect(seen.full).toBeGreaterThan(10);
    expect(seen.sparkline).toBeGreaterThan(10);
  }, 60_000);

  it('keeps the axis ranges, band and ticks identical at every cursor', () => {
    fc.assert(
      fc.property(
        codeArb,
        cursorArb,
        cursorArb,
        modeArb,
        (code, c1, c2, mode) => {
          const a = renderChart(full, code, c1, mode);
          const b = renderChart(full, code, c2, mode);
          try {
            expect(layerHtml(a.svg, mode)).toBe(layerHtml(b.svg, mode));
          } finally {
            a.unmount();
            b.unmount();
          }
        },
      ),
      { numRuns: 100 },
    );
  }, 60_000);
});

describe('P9: hover output (Should 24.1)', () => {
  // One dedicated arbitrary per branch, weighted equally, so both are
  // exercised in every run and the counts below can prove it.
  const pastArb = fc.record({
    branch: fc.constant('past' as const),
    fraction: fc.double({ min: 0, max: 1, noNaN: true }),
  });
  const futureArb = fc.record({
    branch: fc.constant('future' as const),
    fraction: fc.double({ min: 0, max: 1, noNaN: true }),
  });
  const pointerArb = fc.oneof(
    { weight: 1, arbitrary: pastArb },
    { weight: 1, arbitrary: futureArb },
  );

  it('never names an entry later than the cursor, at any pointer position', () => {
    const seen = { past: 0, future: 0 };
    fc.assert(
      fc.property(
        codeArb,
        cursorArb,
        pointerArb,
        modeArb,
        (code, c, pointer, mode) => {
          // The pointer second: at or before the cursor, or after it (past the plot when c is 900).
          const t =
            pointer.branch === 'past'
              ? Math.floor(pointer.fraction * c)
              : c + 1 + Math.floor(pointer.fraction * (WINDOW_END_T - c));
          seen[pointer.branch] += 1;
          const { svg, unmount } = renderChart(full, code, c, mode);
          try {
            svg.getBoundingClientRect = () =>
              ({ left: 0, top: 0, width: 920, height: 160 }) as DOMRect;
            fireEvent.mouseMove(svg, { clientX: 10 + t });
            const root = svg.closest('.gs-chart') as HTMLElement;
            const hover = root.querySelector('.gs-hover-readout');
            if (pointer.branch === 'past') {
              const id = full.index.sampleAt(code, t)?.id;
              expect(id).toBeDefined();
              expect(hover?.textContent).toContain(id);
            } else {
              expect(hover).toBeNull();
              expect(root.querySelector('line.gs-hover-line')).toBeNull();
            }
            // Whatever is hovered, no ID in the chart belongs to a later entry.
            for (const id of root.textContent?.match(/EV-[A-Z]+-\d{6}/g) ??
              []) {
              const at = full.index.tOf(id);
              expect(at, id).toBeDefined();
              expect(at as number, id).toBeLessThanOrEqual(c);
            }
          } finally {
            unmount();
          }
        },
      ),
      { numRuns: 100 },
    );
    expect(seen.past).toBeGreaterThan(10);
    expect(seen.future).toBeGreaterThan(10);
  }, 60_000);
});
