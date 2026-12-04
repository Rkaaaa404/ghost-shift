import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { CheckerResult, Verdict } from '../../engine';
import { ShellContext, type ShellSettings } from '../components/ShellControls';
import type { UiState } from '../state/state';
import { createInitialState } from '../state/state';
import type { AlarmLevel } from '../scene-model';
import { useAlarmLevel } from './use-alarm-level';

function settingsWith(klaxonAt: (level: AlarmLevel) => void): ShellSettings {
  return {
    soundAvailable: true,
    soundOn: true,
    toggleSound: () => undefined,
    reduceEffects: false,
    toggleReduceEffects: () => undefined,
    view3d: true,
    toggleView3d: () => undefined,
    replayColdOpen: () => undefined,
    cue: () => undefined,
    tape: () => undefined,
    klaxonAt,
  };
}

function Probe({ state }: { state: UiState }): React.JSX.Element {
  const level = useAlarmLevel(state);
  return <span data-testid="level">{level}</span>;
}

function Harness({
  state,
  klaxonAt,
}: {
  state: UiState;
  klaxonAt: (level: AlarmLevel) => void;
}): ReactNode {
  return (
    <ShellContext.Provider value={settingsWith(klaxonAt)}>
      <Probe state={state} />
    </ShellContext.Provider>
  );
}

function base(): UiState {
  return createInitialState({ seanceOffline: true });
}

/** A new Current_Result with the given seq and verdict; only the verdict is read by the hook. */
function withResult(state: UiState, seq: number, verdict: Verdict): UiState {
  const result = { verdict } as CheckerResult;
  return { ...state, current: { seq, result, hintRecord: [] } };
}

function levelOf(container: HTMLElement): string | null {
  return container.querySelector('[data-testid="level"]')?.textContent ?? null;
}

describe('useAlarmLevel (night-atmosphere 7.2, 7.5, 7.6)', () => {
  it('raises the level on a wrong result and calls klaxonAt once with the new level', () => {
    const klaxonAt = vi.fn();
    const s0 = base();
    const view = render(<Harness state={s0} klaxonAt={klaxonAt} />);
    expect(levelOf(view.container)).toBe('0');
    view.rerender(<Harness state={withResult(s0, 1, 'contradicted')} klaxonAt={klaxonAt} />);
    expect(levelOf(view.container)).toBe('1');
    expect(klaxonAt).toHaveBeenCalledTimes(1);
    expect(klaxonAt).toHaveBeenLastCalledWith(1);
  });

  it('climbs with each new result and stays at 3 without calling klaxonAt again', () => {
    const klaxonAt = vi.fn();
    let s = base();
    const view = render(<Harness state={s} klaxonAt={klaxonAt} />);
    for (let seq = 1; seq <= 4; seq += 1) {
      s = withResult(s, seq, 'contradicted');
      view.rerender(<Harness state={s} klaxonAt={klaxonAt} />);
    }
    expect(levelOf(view.container)).toBe('3');
    expect(klaxonAt.mock.calls.map(([level]) => level)).toEqual([1, 2, 3]);
  });

  it('resets to 0 on a supported result and calls nothing', () => {
    const klaxonAt = vi.fn();
    let s = { ...withResult(base(), 1, 'contradicted'), accusationCount: 1 };
    const view = render(<Harness state={s} klaxonAt={klaxonAt} />);
    expect(levelOf(view.container)).toBe('1');
    klaxonAt.mockClear();
    s = withResult(s, 2, 'supported');
    view.rerender(<Harness state={s} klaxonAt={klaxonAt} />);
    expect(levelOf(view.container)).toBe('0');
    expect(klaxonAt).not.toHaveBeenCalled();
  });

  it('mounts at initialAlarmLevel and does not count an old result again', () => {
    const klaxonAt = vi.fn();
    const s = { ...withResult(base(), 7, 'contradicted'), accusationCount: 2 };
    const view = render(<Harness state={s} klaxonAt={klaxonAt} />);
    expect(levelOf(view.container)).toBe('2');
    view.rerender(<Harness state={s} klaxonAt={klaxonAt} />);
    expect(levelOf(view.container)).toBe('2');
    expect(klaxonAt).not.toHaveBeenCalled();
  });

  it('ignores the cursor: moving it does not change the level', () => {
    const klaxonAt = vi.fn();
    const s = withResult(base(), 1, 'insufficient');
    const view = render(<Harness state={s} klaxonAt={klaxonAt} />);
    const before = levelOf(view.container);
    view.rerender(<Harness state={{ ...s, cursor: s.cursor + 120 }} klaxonAt={klaxonAt} />);
    expect(levelOf(view.container)).toBe(before);
    expect(klaxonAt).toHaveBeenCalledTimes(0);
  });

  it('renders the same probe output for any seq it has already seen', () => {
    const klaxonAt = vi.fn();
    const s = { ...withResult(base(), 1, 'contradicted'), accusationCount: 1 };
    const view = render(<Harness state={s} klaxonAt={klaxonAt} />);
    view.rerender(<Harness state={{ ...s }} klaxonAt={klaxonAt} />);
    expect(levelOf(view.container)).toBe('1');
    expect(klaxonAt).toHaveBeenCalledTimes(0);
  });
});
