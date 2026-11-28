import { act, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { copy } from '../copy';
import {
  accuse,
  openPage,
  openRoom,
  openWitness,
  pin,
  scrubTo,
  sheet,
} from '../test-support/room';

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

// The intent buttons and the free-text Ask_Box of the Witness_Sheet are rendered by AskBox.
vi.mock('./witness/AskBox', async () => {
  const { Profiler, memo } = await import('react');
  const actual =
    await vi.importActual<typeof import('./witness/AskBox')>(
      './witness/AskBox',
    );
  const Real = actual.AskBox;
  const AskBox = memo(function CountedAskBox(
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
  return { ...actual, AskBox };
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
  it('does not re-render the TrendChart over 10 cursor steps', async () => {
    const { user } = await openRoom();
    // "Last 8 hours" of The Stator's sheet: the trend chart the cursor steps must not redraw.
    await openWitness(user, 'stator');
    await user.click(
      within(sheet('stator')).getByRole('button', {
        name: copy.machines.last8h,
      }),
    );
    const trendAtStart = renders.trend;
    const signalAtStart = renders.signal;
    expect(trendAtStart).toBeGreaterThanOrEqual(1);
    expect(signalAtStart).toBeGreaterThanOrEqual(1);

    await stepRight(user, 10);
    expect(slider()).toHaveAttribute('aria-valuenow', '670');

    expect(renders.trend).toBe(trendAtStart);
    // Control: the cursor-dependent sparklines do re-render, so the counter works.
    expect(renders.signal).toBeGreaterThan(signalAtStart);
  });

  it('does not re-render the Ask_Box, the intent buttons or SeanceSwitch over 10 cursor steps (9.11)', async () => {
    const { user } = await openRoom({ offline: false });
    await openWitness(user, 'belt');
    await user.click(screen.getByRole('button', { name: copy.room.menu }));
    // Let the endpoint probe settle first: its result is a real prop change. The line shows in the Menu (1.6).
    await screen.findByText(copy.seance.unreachable);
    const witnessAtStart = renders.witness;
    const seanceAtStart = renders.seance;
    expect(witnessAtStart).toBeGreaterThanOrEqual(1);
    expect(seanceAtStart).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole('button', { name: copy.intent.timeline }),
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
    await openPage(user, 'clues');
    const open = renders.notebook;
    await stepRight(user, 3);
    expect(renders.notebook).toBeGreaterThan(open);
  });

  it('re-renders the Objective_Tracker only when its text changes', async () => {
    const { user } = await openRoom();
    const start = renders.objective;
    // A pin changes no Lead's text: the tracker keeps its line, so it does not re-render.
    await pin(user, 'EV-SPD-020100');
    expect(renders.objective).toBe(start);

    // Filing the motor-heat cause latches Lead 1: the line moves to Lead 2.
    await accuse(user, copy.hyp['H1-motor-thermal']);
    expect(renders.objective).toBe(start + 1);

    // Scrubbing before the first alarm latches Lead 2: the line moves to Lead 3.
    await scrubTo(user, 340);
    expect(renders.objective).toBe(start + 2);

    // Further steps change no text: no re-render.
    const settled = renders.objective;
    const topBarSettled = renders.topBar;
    await stepRight(user, 5);
    expect(renders.objective).toBe(settled);
    expect(renders.topBar).toBe(topBarSettled);
  });
});
