import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatValue, wallClock } from '../../../engine';
import { copy } from '../../copy';
import { caseDataFor } from '../../test-support/arbitraries';
import { openPage, openRoom } from '../../test-support/room';
import { renderPanel } from '../../test-support/render';
import { SignalChart } from './SignalChart';
import { timeAtPointer } from './geometry';

const data = caseDataFor();

/** The SVG is 920 units wide on a 920 px box, so clientX = 10 + t. */
function boxed(svg: Element): SVGSVGElement {
  (svg as SVGSVGElement).getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 920, height: 160 }) as DOMRect;
  return svg as SVGSVGElement;
}

const chartSvg = (container: HTMLElement): SVGSVGElement =>
  boxed(container.querySelector('svg') as Element);

const hoverText = (): string | null =>
  document.querySelector('.gs-hover-readout')?.textContent ?? null;

function expected(code: 'SPD' | 'CUR', t: number): string {
  const s = data.index.sampleAt(code, t);
  if (s === undefined) throw new Error(`no sample at ${t}`);
  return copy.hoverReadout(
    wallClock(t),
    formatValue(code, s.raw),
    copy.unit[code],
    s.id,
  );
}

describe('timeAtPointer (Should 24.1)', () => {
  it('maps pixels through the viewBox and rejects positions outside the plot', () => {
    const box = { left: 100, width: 460 };
    // Half the size: x of 10 + t is 5 + t / 2 pixels.
    expect(timeAtPointer(100 + 5, box)).toBe(0);
    expect(timeAtPointer(100 + 5 + 225, box)).toBe(450);
    expect(timeAtPointer(100 + 460, box)).toBeNull();
    expect(timeAtPointer(100, box)).toBeNull();
    expect(timeAtPointer(Number.NaN, box)).toBeNull();
    expect(timeAtPointer(50, { left: 0, width: 0 })).toBeNull();
    expect(timeAtPointer(910, { left: 0, width: 920 })).toBe(900);
    expect(timeAtPointer(911, { left: 0, width: 920 })).toBeNull();
  });
});

describe('SignalChart hover and click (Should 24.1)', () => {
  it('shows the value and ID of the sample under the pointer, at or before the cursor', () => {
    const { container } = renderPanel(
      <SignalChart code="SPD" cursor={370} index={data.index} />,
      { data },
    );
    const svg = chartSvg(container);
    expect(hoverText()).toBeNull();
    fireEvent.mouseMove(svg, { clientX: 10 + 100 });
    expect(hoverText()).toBe(expected('SPD', 100));
    expect(hoverText()).toContain(
      data.index.sampleAt('SPD', 100)?.id ?? 'missing',
    );
    expect(container.querySelector('line.gs-hover-line')).not.toBeNull();
    // The cursor's own second counts.
    fireEvent.mouseMove(svg, { clientX: 10 + 370 });
    expect(hoverText()).toBe(expected('SPD', 370));
  });

  it('shows nothing for pointer positions after the cursor or outside the plot', () => {
    const { container } = renderPanel(
      <SignalChart code="SPD" cursor={370} index={data.index} />,
      { data },
    );
    const svg = chartSvg(container);
    for (const x of [10 + 371, 10 + 380, 10 + 900, 3, 915]) {
      fireEvent.mouseMove(svg, { clientX: x });
      expect(hoverText(), `x=${x}`).toBeNull();
      expect(container.querySelector('line.gs-hover-line')).toBeNull();
    }
    // A later sample's ID never appears.
    expect(container.textContent).not.toContain(
      data.index.sampleAt('SPD', 380)?.id ?? 'missing',
    );
  });

  it('clears when the pointer leaves, and when the cursor moves before the hovered second', () => {
    const { container, unmount } = renderPanel(
      <SignalChart code="CUR" cursor={500} index={data.index} />,
      { data },
    );
    const svg = chartSvg(container);
    fireEvent.mouseMove(svg, { clientX: 10 + 400 });
    expect(hoverText()).toBe(expected('CUR', 400));
    fireEvent.mouseLeave(svg);
    expect(hoverText()).toBeNull();
    unmount();

    // The same pointer position under an earlier cursor shows nothing.
    const early = renderPanel(
      <SignalChart code="CUR" cursor={300} index={data.index} />,
      { data },
    );
    fireEvent.mouseMove(chartSvg(early.container), { clientX: 10 + 400 });
    expect(hoverText()).toBeNull();
  });

  it('opens the Evidence_Detail of the hovered sample on click, and nothing after the cursor', () => {
    const { container, dispatch } = renderPanel(
      <SignalChart code="SPD" cursor={370} index={data.index} />,
      { data },
    );
    const svg = chartSvg(container);
    fireEvent.click(svg);
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.mouseMove(svg, { clientX: 10 + 371 });
    fireEvent.click(svg);
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.mouseMove(svg, { clientX: 10 + 250 });
    fireEvent.click(svg);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith({
      type: 'detailOpened',
      id: data.index.sampleAt('SPD', 250)?.id,
    });
  });

  it('opens the detail dialog of the hovered sample on a Machine_Card Sparkline', async () => {
    const { user } = await openRoom();
    await openPage(user, 'machines');
    // The Belt speed card is the third of the four charted machines (CUR, TMP, SPD, VIB).
    const card = screen.getByRole('article', { name: copy.machines.name.SPD });
    const chart = card.querySelector('svg');
    expect(chart).not.toBeNull();
    const svg = boxed(chart as Element);
    fireEvent.mouseMove(svg, { clientX: 10 + 100 });
    fireEvent.click(svg);
    const dialog = await screen.findByRole('dialog');
    const id = dialog.querySelector('dd.gs-mono')?.textContent ?? '';
    expect(id).toMatch(/^EV-[A-Z]{3}-\d{6}$/);
    expect(data.index.tOf(id)).toBe(100);
  });
});
