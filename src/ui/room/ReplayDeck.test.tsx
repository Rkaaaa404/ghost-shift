import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy } from '../copy';
import type { UiState } from '../state/state';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import { fakeTicker } from '../test-support/ticker';
import { ReplayDeck } from './ReplayDeck';

const data = caseDataFor();

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

function setup(cursor: number, extra: Partial<UiState> = {}) {
  const out = renderWithReducer(
    (s: UiState) => (
      <>
        <ReplayDeck
          cursor={s.cursor}
          playback={s.playback}
          index={data.index}
          ticker={fakeTicker()}
        />
        <output data-testid="cursor">{s.cursor}</output>
        <output data-testid="status">{s.playback.status}</output>
        <output data-testid="speed">{s.playback.speed}</output>
        <input aria-label="elsewhere" />
      </>
    ),
    {
      state: readyState(data, {
        cursor,
        maxVisited: Math.max(660, cursor),
        ...extra,
      }),
      data,
    },
  );
  const read = (id: string): string => screen.getByTestId(id).textContent ?? '';
  return { ...out, read };
}

/** The deck's buttons that sit outside the alarm toolbar. */
function deckButtons(): HTMLElement[] {
  const deck = screen.getByRole('region', { name: copy.deck.heading });
  return [...deck.querySelectorAll<HTMLElement>('button')].filter(
    (b) => !b.closest('[role="toolbar"]'),
  );
}

describe('ReplayDeck controls (5.1 to 5.9)', () => {
  it('offers Rewind, −1 s, Play/Pause, +1 s and the Speed_Button, then the Track and its alarm ticks', () => {
    setup(380);
    const names = deckButtons().map(
      (b) => b.getAttribute('aria-label') ?? b.textContent?.trim(),
    );
    expect(names).toEqual([
      copy.deck.rewindName,
      copy.deck.backName,
      '▶ Play',
      copy.deck.forwardName,
      copy.deck.speedName('1x', '4x'),
    ]);
    const deck = screen.getByRole('region', { name: copy.deck.heading });
    expect(
      within(deck).getByRole('slider', { name: 'Scrub time' }),
    ).toBeTruthy();
    expect(
      within(deck).getByRole('toolbar', { name: 'Alarms so far' }),
    ).toBeTruthy();
  });

  it('has no Jump, Previous event, speed radio or Stop-at-alarms control', () => {
    setup(380);
    expect(
      screen.queryByRole('button', {
        name: /Jump to|Previous event/,
      }),
    ).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('shows the Big_Clock and the fixed window', () => {
    setup(380);
    expect(screen.getByText('01:56:20')).toBeInTheDocument();
    expect(screen.getByText(copy.deck.window)).toBeInTheDocument();
  });

  it('Play changes both shape and word, and Pause changes them back', async () => {
    const { user, read } = setup(380);
    const play = screen.getByRole('button', { name: /^Play$/ });
    expect(play.textContent).toContain('▶');
    await user.click(play);
    expect(read('status')).toBe('playing');
    const pause = screen.getByRole('button', { name: /^Pause$/ });
    expect(pause.textContent).toContain('❚❚');
    expect(pause.textContent).not.toContain('Play');
    await user.click(pause);
    expect(read('status')).toBe('paused');
  });

  it('shows End of tape, disabled, at 900', () => {
    setup(900);
    const end = screen.getByRole('button', { name: /End of tape/ });
    expect(end).toBeDisabled();
    expect(end.textContent).toContain('■');
  });

  it('the Speed_Button cycles 1x, 4x, 16x and back, and its name states the current and the next speed (5.2)', async () => {
    const { user, read } = setup(380);
    const speed = (): HTMLElement =>
      screen.getByRole('button', { name: /^Playback speed/ });

    expect(speed()).toHaveTextContent(/^1x$/);
    expect(speed()).toHaveAccessibleName(copy.deck.speedName('1x', '4x'));

    await user.click(speed());
    expect(read('speed')).toBe('4');
    expect(speed()).toHaveTextContent(/^4x$/);
    expect(speed()).toHaveAccessibleName(copy.deck.speedName('4x', '16x'));

    await user.click(speed());
    expect(read('speed')).toBe('16');
    expect(speed()).toHaveAccessibleName(copy.deck.speedName('16x', '1x'));

    await user.click(speed());
    expect(read('speed')).toBe('1');
    expect(speed()).toHaveTextContent(/^1x$/);
  });

  it('the speed persists while paused and does not change the status', async () => {
    const { user, read } = setup(380);
    await user.click(screen.getByRole('button', { name: /^Playback speed/ }));
    await user.click(screen.getByRole('button', { name: /^Playback speed/ }));
    expect(read('speed')).toBe('16');
    expect(read('status')).toBe('paused');
  });

  it('shows "Stops at alarms" beside the clock only while the setting is on (5.9)', () => {
    const { unmount } = setup(380);
    expect(screen.queryByText(copy.deck.stopAtAlarmsFlag)).toBeNull();
    unmount();
    setup(380, {
      playback: { status: 'paused', speed: 1, stopAtAlarms: true },
    });
    expect(screen.getByText(copy.deck.stopAtAlarmsFlag)).toBeInTheDocument();
  });

  it('keeps the key list as visually hidden text, and points the Track at it (5.8)', () => {
    setup(380);
    const keys = document.getElementById('gs-deck-keys');
    expect(keys).toHaveClass('gs-visually-hidden');
    expect(keys?.textContent).toBe(copy.deck.keys);
    expect(screen.getByRole('slider', { name: 'Scrub time' })).toHaveAttribute(
      'aria-describedby',
      'gs-deck-keys',
    );
  });
});

describe('Rewind, −1 s and +1 s (5.1 to 5.5)', () => {
  const step = (name: string): HTMLElement =>
    screen.getByRole('button', { name: new RegExp(`^${name}`) });

  it('shows the three buttons with their visible texts, and no .gs-primary among them', () => {
    setup(380);
    expect(screen.getByRole('button', { name: /^Rewind/ }).textContent).toBe(
      copy.deck.rewind,
    );
    expect(screen.getByRole('button', { name: /^Back one second/ }).textContent).toBe(
      copy.deck.back,
    );
    expect(
      screen.getByRole('button', { name: /^Forward one second/ }).textContent,
    ).toBe(copy.deck.forward);
    const deck = screen.getByRole('region', { name: copy.deck.heading });
    const primary = deck.querySelectorAll('.gs-primary');
    expect(primary).toHaveLength(1);
    expect(primary[0]?.textContent).toContain('Play');
  });

  it('Rewind moves the Cursor to 0, −1 s back one second and +1 s forward one second', async () => {
    const { user, read } = setup(380);
    await user.click(step('Back one second'));
    expect(read('cursor')).toBe('379');
    await user.click(step('Forward one second'));
    expect(read('cursor')).toBe('380');
    await user.click(step('Forward one second'));
    expect(read('cursor')).toBe('381');
    await user.click(step('Rewind to the start'));
    expect(read('cursor')).toBe('0');
  });

  it('pauses Playback first, as a Manual_Cursor_Action (5.3)', async () => {
    const { user, read } = setup(380);
    await user.click(screen.getByRole('button', { name: /^Play$/ }));
    expect(read('status')).toBe('playing');
    await user.click(step('Back one second'));
    expect(read('status')).toBe('paused');
    expect(read('cursor')).toBe('379');
  });

  it('Rewind and −1 s are disabled at 0 and say so in the name (5.4)', () => {
    setup(0);
    const rewind = step('Rewind to the start');
    expect(rewind).toBeDisabled();
    expect(rewind).toHaveAccessibleName(`${copy.deck.rewindName}${copy.deck.atStart}`);
    const back = step('Back one second');
    expect(back).toBeDisabled();
    expect(back).toHaveAccessibleName(`${copy.deck.backName}${copy.deck.atStart}`);
    expect(step('Forward one second')).toBeEnabled();
  });

  it('+1 s is disabled at 900 and says so in the name (5.4)', () => {
    setup(900);
    const forward = step('Forward one second');
    expect(forward).toBeDisabled();
    expect(forward).toHaveAccessibleName(`${copy.deck.forwardName}${copy.deck.atEnd}`);
    expect(step('Rewind to the start')).toBeEnabled();
    expect(step('Back one second')).toBeEnabled();
  });
});

describe('ReplayDeck keys (6.2, 6.6)', () => {
  it('K on the slider toggles once', async () => {
    const { user, read } = setup(380);
    screen.getByRole('slider').focus();
    await user.keyboard('k');
    expect(read('status')).toBe('playing');
    await user.keyboard('K');
    expect(read('status')).toBe('paused');
  });

  it('Space on the slider toggles once', async () => {
    const { user, read } = setup(380);
    screen.getByRole('slider').focus();
    await user.keyboard(' ');
    expect(read('status')).toBe('playing');
  });

  it('K on a deck button toggles', async () => {
    const { user, read } = setup(380);
    screen.getByRole('button', { name: /^Playback speed/ }).focus();
    await user.keyboard('k');
    expect(read('status')).toBe('playing');
  });

  it('K and Space outside the deck do nothing', async () => {
    const { user, read } = setup(380);
    screen.getByLabelText('elsewhere').focus();
    await user.keyboard('k K');
    expect(read('status')).toBe('paused');
  });

  it('the deck holds no text field', () => {
    setup(380);
    const deck = screen.getByRole('region', { name: copy.deck.heading });
    expect(deck.querySelector('input[type="text"], textarea')).toBeNull();
  });
});
