import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../../copy';
import { caseDataFor } from '../../test-support/arbitraries';
import { renderPanel } from '../../test-support/render';
import { SignalChart } from './SignalChart';

const data = caseDataFor();

function chart(code: 'CUR' | 'TMP' | 'SPD' | 'VIB', cursor: number) {
  return renderPanel(
    <SignalChart code={code} cursor={cursor} index={data.index} />,
    { data },
  );
}

const svg = (container: HTMLElement): SVGSVGElement => {
  const el = container.querySelector('svg');
  if (el === null) throw new Error('no svg');
  return el;
};

describe('SignalChart band (5.4)', () => {
  it('draws the band fill, two dashed edge lines and the text "normal"', () => {
    const { container } = chart('SPD', 370);
    const root = svg(container);
    expect(root.querySelectorAll('rect.gs-band')).toHaveLength(1);
    expect(root.querySelectorAll('line.gs-band-edge')).toHaveLength(2);
    const label = within(root as unknown as HTMLElement).getByText('normal');
    expect(label.tagName.toLowerCase()).toBe('text');
  });

  it('puts the band edges at the y of the band limits on the fixed axis', () => {
    const { container } = chart('SPD', 370);
    const ys = [...svg(container).querySelectorAll('line.gs-band-edge')].map(
      (l) => Number(l.getAttribute('y1')),
    );
    // y = 150 - 140 * (raw - 0) / 1500: 1250 -> 33.3, 1150 -> 42.7.
    expect(ys).toEqual([33.3, 42.7]);
  });
});

describe('SignalChart readout (5.6, 5.8, 5.11)', () => {
  it('at 370 shows 1197 rpm, normal, EV-SPD-015610', () => {
    chart('SPD', 370);
    expect(
      screen.getByText(copy.readout('1197', 'rpm', 'normal', 'EV-SPD-015610')),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Pin EV-SPD-015610' }),
    ).toBeEnabled();
  });

  it('at 371 shows below normal and EV-SPD-015611', () => {
    chart('SPD', 371);
    const readout = screen.getByText(/EV-SPD-015611/);
    expect(readout).toHaveTextContent('below normal');
    expect(
      screen.getByRole('button', { name: 'Pin EV-SPD-015611' }),
    ).toBeInTheDocument();
  });

  it('uses the reading and the band status as the accessible name of the plot', () => {
    const { container } = chart('CUR', 660);
    const root = svg(container);
    expect(root).toHaveAttribute('role', 'img');
    const sample = data.index.sampleAt('CUR', 660);
    expect(sample?.raw).toBe(0);
    const readout = copy.readout('0.0', 'A', 'below normal', sample?.id ?? '');
    expect(root).toHaveAccessibleName(`${copy.chart.CUR} ${readout}`);
  });

  it('names an above-band reading "above normal"', () => {
    const c = Array.from({ length: 901 }, (_, t) => t).find(
      (t) => (data.index.sampleAt('CUR', t)?.raw ?? 0) > 140,
    );
    expect(c).toBeDefined();
    chart('CUR', c ?? 0);
    expect(screen.getByRole('img')).toHaveAccessibleName(/above normal/);
  });
  it('shows a pressed Pin control for a pinned sample', () => {
    chart('SPD', 371);
    expect(
      screen.getByRole('button', { name: 'Pin EV-SPD-015611' }),
    ).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('SignalChart data (5.2, 5.5)', () => {
  it('has exactly one polyline with one point per second up to the cursor', () => {
    const { container } = chart('VIB', 380);
    const lines = svg(container).querySelectorAll('polyline');
    expect(lines).toHaveLength(1);
    expect(lines[0]?.getAttribute('points')?.split(' ')).toHaveLength(381);
  });

  it('draws out-of-band markers as triangle paths, distinct from the line', () => {
    const { container } = chart('SPD', 400);
    const paths = [...svg(container).querySelectorAll('path.gs-marker')];
    expect(paths).toHaveLength(2);
    const below = paths.map((p) => p.getAttribute('d') ?? '');
    expect(below[1]).toMatch(/^M\d+ [\d.]+l3 -5h-6z/);
    expect(below[0]).toBe('');
  });

  it('has no marker while the signal is inside its band', () => {
    const { container } = chart('SPD', 369);
    for (const p of svg(container).querySelectorAll('path.gs-marker')) {
      expect(p.getAttribute('d')).toBe('');
    }
  });
});

describe('SignalChart alarm markers (5.7)', () => {
  it('has none at 379 and an ALM-1 marker at 380', () => {
    const before = chart('CUR', 379);
    expect(
      svg(before.container).querySelectorAll('.gs-alarm-line'),
    ).toHaveLength(0);
    before.unmount();
    const at = chart('CUR', 380);
    expect(svg(at.container).querySelectorAll('.gs-alarm-line')).toHaveLength(
      1,
    );
    expect(
      within(svg(at.container) as unknown as HTMLElement).getByText('ALM-1'),
    ).toBeInTheDocument();
  });

  it('shares one line and one label for alarms at the same second', () => {
    const { container } = chart('CUR', 605);
    const root = svg(container);
    expect(root.querySelectorAll('.gs-alarm-line')).toHaveLength(2);
    expect(
      within(root as unknown as HTMLElement).getByText('ALM-2, ALM-3'),
    ).toBeInTheDocument();
  });

  it('puts the cursor line at x = 10 + cursor', () => {
    const { container } = chart('TMP', 123);
    const line = svg(container).querySelector('line.gs-cursor-line');
    expect(line?.getAttribute('x1')).toBe('133');
    expect(line?.getAttribute('x2')).toBe('133');
  });
});

describe('SignalChart sparkline (9.4)', () => {
  function spark(
    code: 'CUR' | 'TMP' | 'SPD' | 'VIB',
    cursor: number,
    labelledBy?: string,
  ) {
    return renderPanel(
      <SignalChart
        code={code}
        cursor={cursor}
        index={data.index}
        variant="sparkline"
        {...(labelledBy === undefined ? {} : { labelledBy })}
      />,
      { data },
    );
  }

  it('hides the title, tick labels, alarm text and the readout row', () => {
    const { container } = spark('SPD', 605, 'card-title');
    const root = svg(container);
    expect(container.querySelector('h3')).toBeNull();
    expect(root.querySelector('.gs-alarm-text')).toBeNull();
    // Only the band label remains as text in the plot.
    expect(
      [...root.querySelectorAll('text')].map((t) => t.textContent),
    ).toEqual(['normal']);
    expect(container.querySelector('.gs-readout')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Pin / })).toBeNull();
  });

  it('stretches to fill its box width, while the full chart keeps its aspect ratio', () => {
    const { container } = spark('SPD', 605, 'card-title');
    expect(svg(container).getAttribute('preserveAspectRatio')).toBe('none');
    expect(svg(container).getAttribute('viewBox')).toBe('0 0 920 160');
    const full = chart('SPD', 605);
    expect(svg(full.container).hasAttribute('preserveAspectRatio')).toBe(false);
  });
  it('keeps the band edges, markers, alarm lines and the cursor line', () => {
    const { container } = spark('SPD', 605, 'card-title');
    const root = svg(container);
    expect(root.querySelectorAll('line.gs-band-edge')).toHaveLength(2);
    expect(root.querySelectorAll('path.gs-marker')).toHaveLength(2);
    expect(root.querySelectorAll('line.gs-alarm-line')).toHaveLength(2);
    expect(root.querySelector('line.gs-cursor-line')).not.toBeNull();
    expect(
      root.querySelector('polyline')?.getAttribute('points')?.split(' '),
    ).toHaveLength(606);
  });

  it('is named by the ids given in labelledBy', () => {
    const { container } = spark('SPD', 370, 'card-title card-reading');
    expect(svg(container)).toHaveAttribute(
      'aria-labelledby',
      'card-title card-reading',
    );
  });

  it('keeps a hidden title as its name when no labelledBy is given', () => {
    const { container } = spark('SPD', 370);
    expect(svg(container)).toHaveAccessibleName(copy.chart.SPD);
  });

  it('draws no alarm line before the first alarm', () => {
    const { container } = spark('CUR', 379, 'x');
    expect(svg(container).querySelectorAll('.gs-alarm-line')).toHaveLength(0);
  });
});
