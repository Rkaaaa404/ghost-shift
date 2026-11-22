import { act, render, screen } from '@testing-library/react';
import { useReducer } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../copy';
import { reducer } from '../state/reducer';
import type { Action } from '../state/actions';
import type { UiState } from '../state/state';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { fakeTicker } from '../test-support/ticker';
import { usePlayback } from './use-playback';

const data = caseDataFor();
const ticker = fakeTicker();

let send: (a: Action) => void = () => undefined;

function Harness({ initial }: { initial: UiState }): React.JSX.Element {
  const [state, dispatch] = useReducer(reducer, initial);
  send = dispatch;
  usePlayback({
    playback: state.playback,
    cursor: state.cursor,
    dispatch,
    ticker,
  });
  return (
    <>
      <output data-testid="cursor">{state.cursor}</output>
      <output data-testid="status">{state.playback.status}</output>
      <output data-testid="polite">{state.announce.polite?.text ?? ''}</output>
    </>
  );
}

const cursor = (): number => Number(screen.getByTestId('cursor').textContent);
const status = (): string => screen.getByTestId('status').textContent ?? '';
const polite = (): string => screen.getByTestId('polite').textContent ?? '';
const run = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const dispatch = (a: Action): void => {
  act(() => send(a));
};

function setup(at: number, reduce = false) {
  const initial = readyState(data, {
    cursor: at,
    maxVisited: Math.max(660, at),
  });
  if (reduce) {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  }
  return render(<Harness initial={initial} />);
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('usePlayback (6.1 to 6.12)', () => {
  it('plays 4x from 0 for 10 s to about 40', () => {
    setup(0);
    dispatch({ type: 'speedSet', speed: 4 });
    dispatch({ type: 'playToggled' });
    run(10_000);
    expect(Math.abs(cursor() - 40)).toBeLessThanOrEqual(1);
    expect(status()).toBe('playing');
  });

  it('16x from 880 stops at 900 after about 1.25 s and pauses', () => {
    setup(880);
    dispatch({ type: 'speedSet', speed: 16 });
    dispatch({ type: 'playToggled' });
    run(1_000);
    expect(cursor()).toBeLessThan(900);
    run(400);
    expect(cursor()).toBe(900);
    expect(status()).toBe('paused');
    expect(polite()).toBe(copy.deck.pausedAt('02:05:00'));
    run(5_000);
    expect(cursor()).toBe(900);
  });

  it('a speed change continues from the current second', () => {
    setup(0);
    dispatch({ type: 'playToggled' });
    run(3_000);
    const at = cursor();
    expect(Math.abs(at - 3)).toBeLessThanOrEqual(1);
    dispatch({ type: 'speedSet', speed: 16 });
    expect(cursor()).toBe(at);
    run(1_000);
    expect(Math.abs(cursor() - (at + 16))).toBeLessThanOrEqual(1);
  });

  it('never skips a second: each tick moves exactly one', () => {
    setup(0);
    dispatch({ type: 'speedSet', speed: 16 });
    dispatch({ type: 'playToggled' });
    let last = 0;
    for (let i = 0; i < 200; i += 1) {
      run(16);
      expect(cursor() - last).toBeLessThanOrEqual(1);
      last = cursor();
    }
    expect(last).toBeGreaterThan(40);
  });

  it.each<[string, Action]>([
    ['cursorSet', { type: 'cursorSet', t: 100 }],
    ['cursorStepped', { type: 'cursorStepped', delta: 1 }],
    ['previousEvent', { type: 'previousEvent' }],
    ['eventJump', { type: 'eventJump', t: 100 }],
    ['knownEndJump', { type: 'knownEndJump' }],
  ])('%s pauses first, once, and playback stays paused', (_n, action) => {
    setup(400);
    dispatch({ type: 'playToggled' });
    run(2_000);
    const before = cursor();
    dispatch(action);
    expect(status()).toBe('paused');
    expect(polite()).toMatch(/^Paused at 0\d:\d\d:\d\d/);
    const after = cursor();
    run(3_000);
    expect(cursor()).toBe(after);
    expect(before).toBeGreaterThan(400);
  });

  it('announces one pause, not one per second', () => {
    setup(0);
    dispatch({ type: 'playToggled' });
    run(5_000);
    expect(polite()).toBe('');
    dispatch({ type: 'playToggled' });
    expect(polite()).toMatch(/^Paused at /);
  });

  it('stops at the alarm second with "Stop at alarms" on, and plays on when asked (Should 30.1)', () => {
    setup(370);
    dispatch({ type: 'stopAtAlarmsToggled' });
    dispatch({ type: 'speedSet', speed: 4 });
    dispatch({ type: 'playToggled' });
    run(1_000);
    expect(cursor()).toBeLessThan(380);
    expect(status()).toBe('playing');
    run(4_000);
    expect(cursor()).toBe(380);
    expect(status()).toBe('paused');
    expect(polite()).toContain(copy.deck.pausedAt('01:56:20'));
    run(5_000);
    expect(cursor()).toBe(380);
    dispatch({ type: 'playToggled' });
    run(2_000);
    expect(cursor()).toBeGreaterThan(380);
    expect(status()).toBe('playing');
  });

  it('plays straight through 380 with "Stop at alarms" off', () => {
    setup(370);
    dispatch({ type: 'speedSet', speed: 4 });
    dispatch({ type: 'playToggled' });
    run(5_000);
    expect(cursor()).toBeGreaterThan(380);
    expect(status()).toBe('playing');
  });

  it('a hidden document pauses and stays paused when visible again', () => {
    setup(0);
    dispatch({ type: 'playToggled' });
    run(2_000);
    const state = vi.spyOn(document, 'visibilityState', 'get');
    state.mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(status()).toBe('paused');
    state.mockReturnValue('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const at = cursor();
    run(3_000);
    expect(status()).toBe('paused');
    expect(cursor()).toBe(at);
  });

  it('plays with reduced motion on (6.9)', () => {
    setup(0, true);
    dispatch({ type: 'speedSet', speed: 4 });
    dispatch({ type: 'playToggled' });
    run(5_000);
    expect(Math.abs(cursor() - 20)).toBeLessThanOrEqual(1);
  });

  it('does not play at 900', () => {
    setup(900);
    dispatch({ type: 'playToggled' });
    run(2_000);
    expect(status()).toBe('paused');
    expect(cursor()).toBe(900);
  });
});
