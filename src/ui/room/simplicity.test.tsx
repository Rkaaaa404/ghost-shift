import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import { openRoom, scrubTo } from '../test-support/room';

/**
 * Requirement 11.7 and the simplicity budget: with the guide skipped, both side
 * panels closed, Cursor 660 and the Backdrop showing, Tab from the top of the
 * page reaches at most ten Tab_Stops, and they are exactly these, in order:
 * the Notebook_Button, the Menu button, the Room_Witness_Control, Rewind, −1 s,
 * Play/Pause, +1 s, the Speed_Button, the Track and the alarm toolbar (one roving stop).
 *
 * A jsdom run has no WebGL, so the scene never loads and the Backdrop shows.
 */

/** The name of a Tab_Stop in the budget's terms. Unknown controls keep their own name. */
function classify(el: HTMLElement): string {
  const name = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim();
  if (el.closest('.gs-backdrop') !== null) return 'witness';
  if (el.classList.contains('gs-walk-toggle')) return 'walk';
  if (el.closest('[role="toolbar"]') !== null) return 'alarms';
  if (el.getAttribute('role') === 'slider') return 'track';
  if (name === copy.room.notebook) return 'notebook';
  if (name === copy.room.menu) return 'menu';
  if (
    [copy.deck.play, copy.deck.pause, copy.deck.endOfTape].some((t) =>
      name.endsWith(t),
    )
  )
    return 'play';
  if (/^Playback speed/.test(name)) return 'speed';
  if (name.startsWith(copy.deck.rewindName)) return 'rewind';
  if (name.startsWith(copy.deck.backName)) return 'back';
  if (name.startsWith(copy.deck.forwardName)) return 'forward';
  return `other: ${name}`;
}

const BUDGET = [
  'notebook',
  'menu',
  'witness',
  'rewind',
  'back',
  'play',
  'forward',
  'speed',
  'track',
  'alarms',
] as const;

describe('simplicity budget (11.7)', () => {
  it('Tab from the top reaches exactly the ten budget stops, in order', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 660);
    act(() => (document.activeElement as HTMLElement | null)?.blur());

    const seen: Element[] = [];
    const stops: string[] = [];
    for (let i = 0; i < 16; i += 1) {
      await user.tab();
      const el = document.activeElement;
      if (el === null || el === document.body) break;
      if (seen.includes(el)) break;
      seen.push(el);
      stops.push(classify(el as HTMLElement));
    }
    expect(
      stops,
      `Tab stops found (${stops.length}): ${stops.join(' > ')}`,
    ).toEqual([...BUDGET]);
  });

  it('the banner holds exactly two buttons, Notebook then Menu (1.1)', async () => {
    await openRoom();
    const names = within(screen.getByRole('banner'))
      .getAllByRole('button')
      .map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim());
    expect(names, `banner buttons found: ${names.join(' | ')}`).toEqual([
      copy.room.notebook,
      copy.room.menu,
    ]);
  });

  it('the deck has seven interactive items: Rewind, −1 s, Play, +1 s, Speed, Track and the alarm toolbar (5.1)', async () => {
    await openRoom();
    const deck = document.querySelector<HTMLElement>('.gs-deck');
    expect(deck).not.toBeNull();
    const items = [
      ...(deck?.querySelectorAll<HTMLElement>(
        'button, [role="slider"], [role="toolbar"]',
      ) ?? []),
    ].filter(
      (el) =>
        el.getAttribute('role') === 'toolbar' ||
        el.closest('[role="toolbar"]') === null,
    );
    const kinds = items.map(classify);
    expect(kinds, `deck items found: ${kinds.join(' | ')}`).toEqual([
      'rewind',
      'back',
      'play',
      'forward',
      'speed',
      'track',
      'alarms',
    ]);
  });

  it('the Notebook has two tabs, Clues and Accuse (7.1)', async () => {
    const { user } = await openRoom();
    await user.click(screen.getByRole('button', { name: copy.room.notebook }));
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent ?? '');
    expect(tabs, `notebook tabs found: ${tabs.join(' | ')}`).toHaveLength(2);
    expect(tabs[0]).toMatch(/^Clues \(/);
    expect(tabs[1]).toBe(copy.notebook.accuse);
  });
});
