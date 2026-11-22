import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../copy';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import type { UiState } from '../state/state';
import { EventList } from './EventList';
import { Scrubber } from './Scrubber';

afterEach(() => {
  vi.unstubAllGlobals();
});

const data = caseDataFor();

function setup(cursor: number) {
  const out = renderWithReducer(
    (s: UiState) => (
      <>
        <Scrubber
          cursor={s.cursor}
          hasPrevious={data.index.previousEventT(s.cursor) !== null}
        />
        <EventList events={data.index.eventsUpTo(s.cursor)} />
        <output data-testid="cursor">{s.cursor}</output>
      </>
    ),
    { state: readyState(data, { cursor, maxVisited: cursor }), data },
  );
  const slider = screen.getByRole('slider', { name: 'Scrub time' });
  const read = (): number => Number(screen.getByTestId('cursor').textContent);
  return { ...out, slider, read };
}

describe('Scrubber keys (4.2, 4.3, 4.4)', () => {
  const cases: [string, number][] = [
    ['{ArrowLeft}', 659],
    ['{ArrowDown}', 659],
    ['{ArrowRight}', 661],
    ['{ArrowUp}', 661],
    ['{Shift>}{ArrowLeft}{/Shift}', 650],
    ['{Shift>}{ArrowRight}{/Shift}', 670],
    ['{Shift>}{ArrowDown}{/Shift}', 650],
    ['{Shift>}{ArrowUp}{/Shift}', 670],
    ['{PageDown}', 600],
    ['{PageUp}', 720],
    ['{Home}', 0],
    ['{End}', 900],
  ];
  it.each(cases)('%s from 660 gives %i', async (keys, expected) => {
    const { user, slider, read } = setup(660);
    slider.focus();
    await user.keyboard(keys);
    expect(read()).toBe(expected);
  });

  it('clamps at 0 and 900', async () => {
    const { user, slider, read } = setup(5);
    slider.focus();
    await user.keyboard('{PageDown}');
    expect(read()).toBe(0);
    await user.keyboard('{ArrowLeft}');
    expect(read()).toBe(0);
    await user.keyboard('{End}{PageUp}{ArrowRight}');
    expect(read()).toBe(900);
  });

  it('prevents the default action of every handled key', () => {
    const { slider } = setup(660);
    for (const key of ['ArrowLeft', 'PageUp', 'Home', 'End', '[']) {
      expect(fireEvent.keyDown(slider, { key })).toBe(false);
    }
    expect(fireEvent.keyDown(slider, { key: 'a' })).toBe(true);
  });

  it('"[" jumps to the previous event, and is a no-op before the first event', async () => {
    const { user, slider, read } = setup(380);
    slider.focus();
    await user.keyboard('[[');
    expect(read()).toBe(340);
    // No event is earlier than 340, so a second press changes nothing.
    await user.keyboard('[[');
    expect(read()).toBe(340);
  });

  it('"[" does nothing when focus is not on the slider (18.2)', async () => {
    const { user, read } = setup(380);
    await user.click(screen.getByRole('button', { name: copy.scrub.back }));
    expect(read()).toBe(379);
    await user.keyboard('[[');
    expect(read()).toBe(379);
  });
});

describe('Scrubber buttons (4.4, 4.7)', () => {
  it('steps one second back and forward', async () => {
    const { user, read } = setup(660);
    await user.click(screen.getByRole('button', { name: '−1 s' }));
    expect(read()).toBe(659);
    await user.click(screen.getByRole('button', { name: '+1 s' }));
    await user.click(screen.getByRole('button', { name: '+1 s' }));
    expect(read()).toBe(661);
  });

  it('Previous event goes back to the last earlier event and is disabled when there is none', async () => {
    const { user, read } = setup(380);
    const prev = screen.getByRole('button', { name: copy.scrub.previousEvent });
    expect(prev).toBeEnabled();
    await user.click(prev);
    expect(read()).toBe(340);
    // 340 is the first event, so there is nothing earlier.
    expect(prev).toBeDisabled();
    await user.click(prev);
    expect(read()).toBe(340);
  });
});

describe('Scrubber aria and text (4.2)', () => {
  it('exposes the slider values and the window bounds', () => {
    const { slider } = setup(380);
    expect(slider).toHaveAttribute('tabindex', '0');
    expect(slider).toHaveAttribute('aria-valuemin', '0');
    expect(slider).toHaveAttribute('aria-valuemax', '900');
    expect(slider).toHaveAttribute('aria-valuenow', '380');
    expect(slider).toHaveAttribute('aria-valuetext', '01:56:20');
    expect(screen.getByText('01:50:00')).toBeInTheDocument();
    expect(screen.getByText('02:05:00')).toBeInTheDocument();
    expect(screen.getByText(copy.scrub.help)).toBeInTheDocument();
  });
});

describe('Scrubber pointer drag (4.5)', () => {
  it('sends at most one cursorSet per frame and flushes on pointerup', () => {
    const callbacks: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      callbacks.push(cb);
      return callbacks.length;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      callbacks[id - 1] = () => undefined;
    });
    const { slider, read } = setup(660);
    slider.getBoundingClientRect = () =>
      ({ left: 100, width: 900, top: 0, height: 20 }) as DOMRect;
    fireEvent.pointerDown(slider, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(slider, { clientX: 250, pointerId: 1 });
    fireEvent.pointerMove(slider, { clientX: 400.4, pointerId: 1 });
    // Nothing dispatched yet: the frame has not fired.
    expect(read()).toBe(660);
    expect(callbacks.filter((c) => c).length).toBe(1);
    act(() => {
      callbacks[0]?.(0);
    });
    expect(read()).toBe(300);
    fireEvent.pointerMove(slider, { clientX: 700, pointerId: 1 });
    fireEvent.pointerUp(slider, { clientX: 700, pointerId: 1 });
    expect(read()).toBe(600);
    // After release, moves are ignored.
    fireEvent.pointerMove(slider, { clientX: 100, pointerId: 1 });
    expect(read()).toBe(600);
  });
});

describe('EventList (4.6, 4.8)', () => {
  it('lists exactly the events up to 380 and none later', () => {
    setup(380);
    const texts = screen
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '');
    expect(texts).toEqual([
      '01:55:40 · Note 2: "rattle near line 3 guide rail."',
      '01:56:20 · Torque warning bit (1) set',
      '01:56:20 · Alarm 1: TORQUE WARNING',
    ]);
    expect(screen.queryByText(/next event/i)).toBeNull();
  });

  it('shows "No events yet." before the first event', () => {
    setup(339);
    expect(screen.getByText(copy.events.empty)).toBeInTheDocument();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('jumping to an event moves the cursor to its time', async () => {
    const { user, read } = setup(380);
    await user.click(screen.getByRole('button', { name: /^01:55:40 · / }));
    expect(read()).toBe(340);
  });
});

describe('Scrubber chrome="track" (5.8, 5.9)', () => {
  function setupTrack(cursor: number, onTogglePlay?: () => void) {
    const out = renderWithReducer(
      (s: UiState) => (
        <>
          <Scrubber
            cursor={s.cursor}
            hasPrevious={data.index.previousEventT(s.cursor) !== null}
            chrome="track"
            {...(onTogglePlay === undefined ? {} : { onTogglePlay })}
          />
          <output data-testid="cursor">{s.cursor}</output>
        </>
      ),
      { state: readyState(data, { cursor, maxVisited: cursor }), data },
    );
    const slider = screen.getByRole('slider', { name: 'Scrub time' });
    const read = (): number => Number(screen.getByTestId('cursor').textContent);
    return { ...out, slider, read };
  }

  it('renders only the slider', () => {
    setupTrack(660);
    expect(screen.getAllByRole('slider')).toHaveLength(1);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByText(copy.scrub.help)).toBeNull();
  });

  const cases: [string, number][] = [
    ['{ArrowLeft}', 659],
    ['{ArrowRight}', 661],
    ['{Shift>}{ArrowLeft}{/Shift}', 650],
    ['{Shift>}{ArrowRight}{/Shift}', 670],
    ['{PageDown}', 600],
    ['{PageUp}', 720],
    ['{Home}', 0],
    ['{End}', 900],
  ];
  it.each(cases)('%s from 660 gives %i', async (keys, expected) => {
    const { user, slider, read } = setupTrack(660);
    slider.focus();
    await user.keyboard(keys);
    expect(read()).toBe(expected);
  });

  it('"[" jumps to the previous event', async () => {
    const { user, slider, read } = setupTrack(380);
    slider.focus();
    await user.keyboard('[[');
    expect(read()).toBe(340);
  });

  it('Space, k and K call onTogglePlay and prevent the default', async () => {
    const toggle = vi.fn();
    const { user, slider } = setupTrack(660, toggle);
    slider.focus();
    await user.keyboard(' ');
    await user.keyboard('k');
    await user.keyboard('K');
    expect(toggle).toHaveBeenCalledTimes(3);
    expect(fireEvent.keyDown(slider, { key: ' ' })).toBe(false);
  });

  it('Space does nothing without onTogglePlay', async () => {
    const { user, slider, read } = setupTrack(660);
    slider.focus();
    await user.keyboard(' ');
    expect(read()).toBe(660);
    expect(fireEvent.keyDown(slider, { key: ' ' })).toBe(true);
  });
});
