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
          knownEnd={s.maxVisited}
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

describe('ReplayDeck controls (5.1 to 5.11)', () => {
  it('lists the controls in the 5.2 order', () => {
    setup(380);
    const deck = screen.getByRole('region', { name: copy.deck.heading });
    const names = [...deck.querySelectorAll<HTMLElement>('button')]
      .filter((b) => !b.closest('[role="toolbar"]'))
      .map((b) => b.getAttribute('aria-label') ?? b.textContent?.trim());
    expect(names).toEqual([
      'Rewind to start',
      'Back one second',
      '▶ Play',
      'Forward one second',
      'Jump to 02:01:00',
      '1x',
      '4x',
      '16x',
      'Previous event',
      // The optional Should 30.1 switch comes after the required controls (5.2).
      'Stop at alarms',
    ]);
    expect(
      within(deck).getByRole('slider', { name: 'Scrub time' }),
    ).toBeTruthy();
    expect(
      within(deck).getByRole('toolbar', { name: 'Alarms so far' }),
    ).toBeTruthy();
  });

  it('keeps the transport words in label spans, so a narrow deck can shorten them and the names stay', () => {
    setup(380);
    const deck = screen.getByRole('region', { name: copy.deck.heading });
    for (const name of [
      'Rewind to start',
      'Back one second',
      'Forward one second',
      'Previous event',
    ]) {
      const button = within(deck).getByRole('button', { name });
      expect(button.getAttribute('aria-label')).toBe(name);
      expect(button.querySelector('.gs-deck-label')).not.toBeNull();
    }
  });
  it('Start, step back and step forward move the cursor', async () => {
    const { user, read } = setup(380);
    await user.click(screen.getByRole('button', { name: 'Back one second' }));
    expect(read('cursor')).toBe('379');
    await user.click(
      screen.getByRole('button', { name: 'Forward one second' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Forward one second' }),
    );
    expect(read('cursor')).toBe('381');
    await user.click(screen.getByRole('button', { name: 'Rewind to start' }));
    expect(read('cursor')).toBe('0');
  });

  it('Play changes both shape and word, and Pause changes them back', async () => {
    const { user, read } = setup(380);
    const play = screen.getByRole('button', { name: /Play/ });
    expect(play.textContent).toContain('▶');
    await user.click(play);
    expect(read('status')).toBe('playing');
    const pause = screen.getByRole('button', { name: /Pause/ });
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

  it('Jump to the Known_End is a Player_Time and is disabled at Known_End', async () => {
    const { user, read } = setup(380);
    const jump = screen.getByRole('button', { name: 'Jump to 02:01:00' });
    expect(jump.querySelector('time[data-player-time]')?.textContent).toBe(
      '02:01:00',
    );
    expect(jump).toBeEnabled();
    await user.click(jump);
    expect(read('cursor')).toBe('660');
    expect(jump).toBeDisabled();
  });

  it('Speed is a radio group that defaults to 1x and keeps the play status', async () => {
    const { user, read } = setup(380);
    const group = screen.getByRole('radiogroup', { name: copy.deck.speed });
    expect(within(group).getByRole('radio', { name: '1x' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: /Play/ }));
    await user.click(within(group).getByRole('radio', { name: '16x' }));
    expect(read('speed')).toBe('16');
    expect(read('status')).toBe('playing');
  });

  it('Previous event jumps back and is disabled before the first event', async () => {
    const { user, read } = setup(380);
    const prev = screen.getByRole('button', { name: /Previous event/ });
    await user.click(prev);
    expect(read('cursor')).toBe('340');
    expect(prev).toBeDisabled();
  });

  it('"Stop at alarms" is an off-by-default switch that keeps the cursor and status (Should 30.1)', async () => {
    const { user, read } = setup(380);
    const stop = screen.getByRole('switch', { name: copy.deck.stopAtAlarms });
    expect(stop).toHaveAttribute('aria-checked', 'false');
    await user.click(stop);
    expect(stop).toHaveAttribute('aria-checked', 'true');
    expect(read('cursor')).toBe('380');
    expect(read('status')).toBe('paused');
    await user.click(stop);
    expect(stop).toHaveAttribute('aria-checked', 'false');
  });

  it('shows the Big_Clock, the window line and the key list', () => {
    setup(380);
    expect(screen.getByText('01:56:20')).toBeInTheDocument();
    expect(screen.getByText(copy.deck.window)).toBeInTheDocument();
    expect(screen.getByText(copy.deck.keys)).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Scrub time' })).toHaveAttribute(
      'aria-describedby',
      'gs-deck-keys',
    );
  });
});

describe('ReplayDeck keys (5.9, R6)', () => {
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
    screen.getByRole('button', { name: 'Back one second' }).focus();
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
