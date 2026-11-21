import { act, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { copy } from './copy';
import { renderApp } from './test-support/render';

const renders = vi.hoisted(() => ({
  trend: 0,
  signal: 0,
  witness: 0,
  seance: 0,
}));

// Each chart module is wrapped so a React <Profiler> counts commits of that
// chart's subtree. The wrapper is memoised, so it only reaches the Profiler
// when the layer passes it new props.
vi.mock('./panels/charts/TrendChart', async () => {
  const { Profiler, memo } = await import('react');
  const actual = await vi.importActual<
    typeof import('./panels/charts/TrendChart')
  >('./panels/charts/TrendChart');
  const Real = actual.TrendChart;
  const TrendChart = memo(function CountedTrendChart(
    props: React.ComponentProps<typeof Real>,
  ) {
    return (
      <Profiler
        id="trend"
        onRender={() => {
          renders.trend += 1;
        }}
      >
        <Real {...props} />
      </Profiler>
    );
  });
  return { ...actual, TrendChart };
});

vi.mock('./panels/charts/SignalChart', async () => {
  const { Profiler, memo } = await import('react');
  const actual = await vi.importActual<
    typeof import('./panels/charts/SignalChart')
  >('./panels/charts/SignalChart');
  const Real = actual.SignalChart;
  const SignalChart = memo(function CountedSignalChart(
    props: React.ComponentProps<typeof Real>,
  ) {
    return (
      <Profiler
        id="signal"
        onRender={() => {
          renders.signal += 1;
        }}
      >
        <Real {...props} />
      </Profiler>
    );
  });
  return { ...actual, SignalChart };
});

// The witness list and the intent buttons are both rendered by WitnessPanel.
vi.mock('./panels/WitnessPanel', async () => {
  const { Profiler, memo } = await import('react');
  const actual = await vi.importActual<typeof import('./panels/WitnessPanel')>(
    './panels/WitnessPanel',
  );
  const Real = actual.WitnessPanel;
  const WitnessPanel = memo(function CountedWitnessPanel(
    props: React.ComponentProps<typeof Real>,
  ) {
    return (
      <Profiler
        id="witness"
        onRender={() => {
          renders.witness += 1;
        }}
      >
        <Real {...props} />
      </Profiler>
    );
  });
  return { ...actual, WitnessPanel };
});

vi.mock('./panels/SeanceSwitch', async () => {
  const { Profiler, memo } = await import('react');
  const actual = await vi.importActual<typeof import('./panels/SeanceSwitch')>(
    './panels/SeanceSwitch',
  );
  const Real = actual.SeanceSwitch;
  const SeanceSwitch = memo(function CountedSeanceSwitch(
    props: React.ComponentProps<typeof Real>,
  ) {
    return (
      <Profiler
        id="seance"
        onRender={() => {
          renders.seance += 1;
        }}
      >
        <Real {...props} />
      </Profiler>
    );
  });
  return { ...actual, SeanceSwitch };
});

describe('InvestigationLayer render counts (21.2)', () => {
  it('does not re-render either TrendChart over 10 cursor steps', async () => {
    const { user } = renderApp();
    await user.keyboard('{Escape}');
    const slider = await screen.findByRole('slider', { name: 'Scrub time' });
    const trendAtStart = renders.trend;
    const signalAtStart = renders.signal;
    expect(trendAtStart).toBeGreaterThanOrEqual(2);
    expect(signalAtStart).toBeGreaterThanOrEqual(4);

    for (let i = 0; i < 10; i += 1) await user.keyboard('{ArrowRight}');
    expect(slider).toHaveAttribute('aria-valuenow', '670');

    expect(renders.trend).toBe(trendAtStart);
    // Control: the cursor-dependent charts do re-render, so the counter works.
    expect(renders.signal).toBeGreaterThan(signalAtStart);
  });

  it('does not re-render the witness list, the intent buttons or SeanceSwitch over 10 cursor steps (9.11)', async () => {
    const { user } = renderApp();
    await user.keyboard('{Escape}');
    const slider = await screen.findByRole('slider', { name: 'Scrub time' });
    // Let the endpoint probe settle first: its result is a real prop change.
    await screen.findByText(copy.seance.unreachable);
    const witnessAtStart = renders.witness;
    const seanceAtStart = renders.seance;
    expect(witnessAtStart).toBeGreaterThanOrEqual(1);
    expect(seanceAtStart).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole('button', { name: copy.intent.observe }),
    ).toBeDefined();

    act(() => slider.focus());
    for (let i = 0; i < 10; i += 1) await user.keyboard('{ArrowRight}');
    expect(slider).toHaveAttribute('aria-valuenow', '670');

    expect(renders.witness).toBe(witnessAtStart);
    expect(renders.seance).toBe(seanceAtStart);
  });
});
