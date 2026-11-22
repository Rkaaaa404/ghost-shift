import { act, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { copy } from '../copy';
import { openPage, openRoom, pin, scrubTo } from '../test-support/room';

const renders = vi.hoisted(() => ({
  trend: 0,
  signal: 0,
  witness: 0,
  seance: 0,
  topBar: 0,
  menu: 0,
  objective: 0,
  notebook: 0,
}));

// Each module is wrapped so a React <Profiler> counts commits of that
// component's subtree. The wrapper is memoised, so it only reaches the Profiler
// when its parent passes it new props.
vi.mock('../panels/charts/TrendChart', async () => {
  const { Profiler, memo } = await import('react');
  const actual = await vi.importActual<
    typeof import('../panels/charts/TrendChart')
  >('../panels/charts/TrendChart');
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

vi.mock('../panels/charts/SignalChart', async () => {
  const { Profiler, memo } = await import('react');
  const actual = await vi.importActual<
    typeof import('../panels/charts/SignalChart')
  >('../panels/charts/SignalChart');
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
vi.mock('../panels/WitnessPanel', async () => {
  const { Profiler, memo } = await import('react');
  const actual = await vi.importActual<typeof import('../panels/WitnessPanel')>(
    '../panels/WitnessPanel',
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

vi.mock('../panels/SeanceSwitch', async () => {
  const { Profiler, memo } = await import('react');
  const actual = await vi.importActual<typeof import('../panels/SeanceSwitch')>(
    '../panels/SeanceSwitch',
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

vi.mock('./TopBar', async () => {
  const { Profiler, memo } = await import('react');
  const actual = await vi.importActual<typeof import('./TopBar')>('./TopBar');
  const Real = actual.TopBar;
  const TopBar = memo(function CountedTopBar(
    props: React.ComponentProps<typeof Real>,
  ) {
    return (
      <Profiler
        id="topbar"
        onRender={() => {
          renders.topBar += 1;
        }}
      >
        <Real {...props} />
      </Profiler>
    );
  });
  return { ...actual, TopBar };
});

vi.mock('./Menu', async () => {
  const { Profiler, memo } = await import('react');
  const actual = await vi.importActual<typeof import('./Menu')>('./Menu');
  const Real = actual.Menu;
  const Menu = memo(function CountedMenu(
    props: React.ComponentProps<typeof Real>,
  ) {
    return (
      <Profiler
        id="menu"
        onRender={() => {
          renders.menu += 1;
        }}
      >
        <Real {...props} />
      </Profiler>
    );
  });
  return { ...actual, Menu };
});

vi.mock('./ObjectiveTracker', async () => {
  const { Profiler, memo } = await import('react');
  const actual =
    await vi.importActual<typeof import('./ObjectiveTracker')>(
      './ObjectiveTracker',
    );
  const Real = actual.ObjectiveTracker;
  const ObjectiveTracker = memo(function CountedObjectiveTracker(
    props: React.ComponentProps<typeof Real>,
  ) {
    return (
      <Profiler
        id="objective"
        onRender={() => {
          renders.objective += 1;
        }}
      >
        <Real {...props} />
      </Profiler>
    );
  });
  return { ...actual, ObjectiveTracker };
});

// Not memoised on purpose: it counts every time the room renders the Notebook at all.
vi.mock('../notebook/Notebook', async () => {
  const actual = await vi.importActual<typeof import('../notebook/Notebook')>(
    '../notebook/Notebook',
  );
  const Real = actual.Notebook;
  function CountedNotebook(props: React.ComponentProps<typeof Real>) {
    renders.notebook += 1;
    return Real(props);
  }
  return { ...actual, Notebook: CountedNotebook };
});

const slider = (): HTMLElement =>
  screen.getByRole('slider', { name: copy.scrub.label });

async function stepRight(
  user: Awaited<ReturnType<typeof openRoom>>['user'],
  times: number,
): Promise<void> {
  act(() => slider().focus());
  for (let i = 0; i < times; i += 1) await user.keyboard('{ArrowRight}');
}

describe('RoomScreen render counts (21.2)', () => {
  it('does not re-render either TrendChart over 10 cursor steps', async () => {
    const { user } = await openRoom();
    await openPage(user, 'machines');
    // "Last 8 hours" of the winding and vibration cards: the two trend charts.
    for (const toggle of screen.getAllByRole('button', {
      name: copy.machines.last8h,
    })) {
      await user.click(toggle);
    }
    const trendAtStart = renders.trend;
    const signalAtStart = renders.signal;
    expect(trendAtStart).toBeGreaterThanOrEqual(2);
    expect(signalAtStart).toBeGreaterThanOrEqual(4);

    await stepRight(user, 10);
    expect(slider()).toHaveAttribute('aria-valuenow', '670');

    expect(renders.trend).toBe(trendAtStart);
    // Control: the cursor-dependent sparklines do re-render, so the counter works.
    expect(renders.signal).toBeGreaterThan(signalAtStart);
  });

  it('does not re-render the witness list, the intent buttons or SeanceSwitch over 10 cursor steps (9.11)', async () => {
    const { user } = await openRoom({ offline: false });
    // Let the endpoint probe settle first: its result is a real prop change.
    await screen.findByText(copy.seance.unreachable);
    await openPage(user, 'witnesses');
    await user.click(screen.getByRole('button', { name: copy.room.menu }));
    const witnessAtStart = renders.witness;
    const seanceAtStart = renders.seance;
    expect(witnessAtStart).toBeGreaterThanOrEqual(1);
    expect(seanceAtStart).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole('button', { name: copy.intent.observe }),
    ).toBeDefined();

    await stepRight(user, 10);
    expect(slider()).toHaveAttribute('aria-valuenow', '670');

    expect(renders.witness).toBe(witnessAtStart);
    expect(renders.seance).toBe(seanceAtStart);
  });
});

describe('RoomScreen render counts (25.3)', () => {
  it('does not re-render the Top_Bar shell, the Menu or a closed Notebook over 10 cursor steps', async () => {
    const { user } = await openRoom();
    // Open the Menu once, so it is mounted while the cursor moves.
    await user.click(screen.getByRole('button', { name: copy.room.menu }));
    const before = { ...renders };
    expect(before.topBar).toBeGreaterThanOrEqual(1);
    expect(before.menu).toBeGreaterThanOrEqual(1);
    expect(
      screen.queryByRole('region', { name: copy.room.notebook }),
    ).toBeNull();

    const signalBefore = renders.signal;
    await stepRight(user, 10);
    expect(slider()).toHaveAttribute('aria-valuenow', '670');

    expect(renders.topBar).toBe(before.topBar);
    expect(renders.menu).toBe(before.menu);
    expect(renders.notebook).toBe(before.notebook);
    expect(renders.objective).toBe(before.objective);
    // Control: the Cursor did move, and what depends on it was not frozen.
    expect(slider()).not.toHaveAttribute('aria-valuenow', '660');
    expect(renders.signal).toBeGreaterThanOrEqual(signalBefore);
  });

  it('re-renders an open Notebook on a Cursor change, so the closed count above is not a broken counter', async () => {
    const { user } = await openRoom();
    await openPage(user, 'machines');
    const open = renders.notebook;
    await stepRight(user, 3);
    expect(renders.notebook).toBeGreaterThan(open);
  });

  it('re-renders the Objective_Tracker only when its text changes', async () => {
    const { user } = await openRoom();
    await openPage(user, 'machines');
    // One pin: "Clues: 1" replaces "Clues: 0".
    const start = renders.objective;
    await pin(user, 'EV-SPD-020100');
    expect(renders.objective).toBe(start + 1);

    // Stepping back one second hides that pin: "Clues: 0" again, one change.
    await scrubTo(user, 659);
    expect(renders.objective).toBe(start + 2);

    // Further steps change no text (no pin is visible either way): no re-render.
    // The scrub itself crosses 605, where Replay cold open turns on, a real Top_Bar prop change.
    await scrubTo(user, 640);
    const settled = renders.objective;
    const topBarSettled = renders.topBar;
    await stepRight(user, 5);
    expect(renders.objective).toBe(settled);
    expect(renders.topBar).toBe(topBarSettled);
  });
});
