import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../../copy';
import { caseDataFor } from '../../test-support/arbitraries';
import { renderPanel } from '../../test-support/render';
import { TrendChart } from './TrendChart';

const data = caseDataFor();

describe('TrendChart (5.9)', () => {
  it.each(['VIB', 'TMP'] as const)(
    '%s renders the whole series, the band and a lowest/highest summary',
    (code) => {
      const { container } = renderPanel(
        <TrendChart code={code} index={data.index} />,
        { data },
      );
      const svg = container.querySelector('svg');
      expect(svg).not.toBeNull();
      expect(svg?.querySelectorAll('polyline')).toHaveLength(1);
      expect(
        svg?.querySelector('polyline')?.getAttribute('points')?.split(' '),
      ).toHaveLength(480);
      expect(svg?.querySelectorAll('rect.gs-band')).toHaveLength(1);
      expect(svg?.querySelectorAll('line.gs-band-edge')).toHaveLength(2);
      expect(svg?.querySelector('line.gs-cursor-line')).toBeNull();
      expect(
        within(svg as unknown as HTMLElement).getByText('normal'),
      ).toBeInTheDocument();
      const { lowest, highest } = data.index.trend[code];
      const summary = screen.getByText(/^Lowest /);
      expect(summary).toHaveTextContent(lowest?.id ?? 'missing');
      expect(summary).toHaveTextContent(highest?.id ?? 'missing');
      expect(summary).toHaveTextContent('Normal band');
      expect(svg).toHaveAccessibleName(new RegExp(copy.trend[code]));
    },
  );

  it('renders identically at every cursor, because it takes none', () => {
    const a = renderPanel(<TrendChart code="VIB" index={data.index} />, {
      data,
    });
    const html = a.container.outerHTML.replace(/_r_[0-9a-z]+_/g, 'ID');
    a.unmount();
    const b = renderPanel(<TrendChart code="VIB" index={data.index} />, {
      data,
    });
    expect(b.container.outerHTML.replace(/_r_[0-9a-z]+_/g, 'ID')).toBe(html);
  });

  it('has exactly one Pin control, for the focused trend point (Should 24.6)', () => {
    renderPanel(<TrendChart code="TMP" index={data.index} />, { data });
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName(/^Pin EV-TRD-TMP-/);
  });
});
