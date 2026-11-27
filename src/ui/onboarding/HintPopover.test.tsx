import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { wallClock } from '../../engine';
import { copy } from '../copy';
import { createFakeFetch } from '../test-support/fake-fetch';
import {
  accuse,
  openFromMenu,
  openPage,
  openRoom,
  pin,
  scrubTo,
  section,
} from '../test-support/room';
import type { RoomUser } from '../test-support/room';

const CSS = readFileSync(join(process.cwd(), 'src/ui/theme/app.css'), 'utf8');

const A = 'EV-SPD-015611';
const C = 'EV-SPD-015610';
const B = 'EV-STS-015620-B1';

const popover = (): HTMLElement =>
  screen.getByRole('dialog', { name: copy.hints.heading });
const another = (): HTMLElement =>
  within(popover()).getByRole('button', { name: copy.hints.another });

async function openHints(user: RoomUser): Promise<void> {
  await openFromMenu(user, copy.menu.hint);
  popover();
}

describe('hint popover: tiers in order (18.1, 18.2, 18.3)', () => {
  it('shows nothing until a tier is asked for, then tier 1, then tier 2, in order', async () => {
    const { user } = await openRoom();
    await openHints(user);
    expect(popover().querySelectorAll('li')).toHaveLength(0);
    await user.click(another());
    expect(popover().querySelectorAll('ol > li')).toHaveLength(1);
    expect(popover()).toHaveTextContent(
      copy.hints.tiers['find-change'][1] ?? '',
    );
    await user.click(another());
    const items = [...popover().querySelectorAll('ol > li')];
    expect(items.map((li) => li.textContent)).toEqual([
      copy.hints.tiers['find-change'][1],
      copy.hints.tiers['find-change'][2],
    ]);
  });

  it('closes with Escape and with its button, and returns focus to the Menu button', async () => {
    const { user } = await openRoom();
    await openHints(user);
    expect(popover().contains(document.activeElement)).toBe(true);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: copy.room.menu })).toHaveFocus();
    await openHints(user);
    await user.click(
      within(popover()).getByRole('button', { name: copy.hints.close }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: copy.room.menu })).toHaveFocus();
  });
});

describe('hint popover: tier 3 behind a confirmation (18.4, 18.11, R10)', () => {
  async function toTier3(user: RoomUser): Promise<void> {
    await openHints(user);
    await user.click(another());
    await user.click(another());
  }

  it('asks first, and Cancel shows no answer and records no tier 3', async () => {
    const { user } = await openRoom();
    await toTier3(user);
    await user.click(another());
    const dialog = screen.getByRole('dialog', { name: copy.hints.confirm });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(
      within(dialog).getByRole('button', { name: copy.hints.showAnswer }),
    ).toBeTruthy();
    await user.click(
      within(dialog).getByRole('button', { name: copy.hints.cancel }),
    );
    expect(
      screen.queryByRole('dialog', { name: copy.hints.confirm }),
    ).toBeNull();
    expect(popover().textContent).not.toContain(copy.hyp['H3-jam']);
    // Escape in the confirmation closes only the confirmation (D20).
    await user.click(another());
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('dialog', { name: copy.hints.confirm }),
    ).toBeNull();
    expect(popover()).toBeTruthy();
  });

  it('after confirming at 660 it names Conveyor jammed and lists the candidate IDs as chips', async () => {
    const { user } = await openRoom();
    await toTier3(user);
    await user.click(another());
    await user.click(
      screen.getByRole('button', { name: copy.hints.showAnswer }),
    );
    const text = popover().textContent ?? '';
    expect(text).toContain(copy.hints.answerFind(copy.hyp['H3-jam']));
    // The candidates of 18.11: a slow belt reading, a current rise or the alarm bit, and the last normal reading.
    for (const id of [A, C]) {
      expect(within(popover()).getAllByText(id).length).toBeGreaterThan(0);
    }
    for (const row of [
      copy.hints.chipRows.a,
      copy.hints.chipRows.b,
      copy.hints.chipRows.c,
    ]) {
      expect(text).toContain(row);
    }
    // Each chip is a plain label, an ID and a Pin control (18.7).
    expect(
      within(popover()).getAllByRole('button', { name: `Pin ${A}` }),
    ).toHaveLength(1);
    // Nothing more to offer, and focus stays inside the popover.
    expect(
      within(popover()).queryByRole('button', { name: copy.hints.another }),
    ).toBeNull();
    expect(popover().contains(document.activeElement)).toBe(true);
    // The answer hint never reveals the Coroner's report (R10).
    expect(screen.queryByRole('region', { name: copy.h.coroner })).toBeNull();
  });

  it('says "Already pinned." for a condition the pins meet', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 371);
    await pin(user, A);
    await user.click(
      screen.getByRole('button', { name: copy.deck.jumpTo('02:01:00') }),
    );
    await toTier3(user);
    await user.click(another());
    await user.click(
      screen.getByRole('button', { name: copy.hints.showAnswer }),
    );
    expect(popover().textContent).toContain(
      `${copy.hints.chipRows.a} ${copy.hints.alreadyPinned}`,
    );
  });
});

describe('hint popover: nothing visible yet (18.5, 18.6, 18.11)', () => {
  it('at 300 with no pins no tier names a signal, a jam or a value, and later tiers send the player to the known end', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 300);
    await openHints(user);
    await user.click(another());
    await user.click(another());
    await user.click(another());
    await user.click(
      screen.getByRole('button', { name: copy.hints.showAnswer }),
    );
    const text = popover().textContent ?? '';
    expect(text).not.toMatch(/belt|speed|current|torque|jam|conveyor|\d{3,}/i);
    expect(popover().querySelectorAll('.gs-chip')).toHaveLength(0);
    const known = wallClock(660);
    expect(text).toContain(
      copy.hints.withKnown(copy.hints.tiers['not-visible'][2] ?? '', known),
    );
    // The time is a Player_Time.
    const times = [...popover().querySelectorAll('time[data-player-time]')];
    expect(times.length).toBeGreaterThan(0);
    expect(times.every((el) => el.textContent === known)).toBe(true);
  });
});

describe('hint popover: Hint_Record on the next verdict (18.8)', () => {
  it('shows "Hints used: none" with no hint and the opened tiers in order after hints', async () => {
    const plain = await openRoom();
    await accuse(plain.user, copy.hyp['H3-jam']);
    expect(section(copy.h.verdict).textContent).toContain(copy.hintsUsed([]));
    plain.unmount();

    const { user } = await openRoom();
    await openHints(user);
    await user.click(another());
    await user.click(another());
    await user.click(
      within(popover()).getByRole('button', { name: copy.hints.close }),
    );
    await accuse(user, copy.hyp['H3-jam']);
    expect(section(copy.h.verdict).textContent).toContain(
      copy.hintsUsed([1, 2]),
    );
    // A later hint is not in the earlier accusation's record.
    await openHints(user);
    await user.click(another());
    await user.click(
      within(popover()).getByRole('button', { name: copy.hints.close }),
    );
    await openPage(user, 'accuse');
    expect(section(copy.h.verdict).textContent).toContain(
      copy.hintsUsed([1, 2]),
    );
  });
});

describe('hint popover: the screen and the network (18.9, R14)', () => {
  it('is limited by the deck height so it never covers the deck', async () => {
    const { user } = await openRoom();
    await openHints(user);
    expect(popover()).toHaveClass('gs-popover', 'gs-hint');
    const rule = /\.gs-popover\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? '';
    expect(rule).toMatch(
      /max-height:\s*calc\(100dvh - 48px - var\(--gs-deck-height/,
    );
    expect(rule).toMatch(/overflow-y:\s*auto/);
    expect(
      screen.getByRole('region', { name: copy.deck.heading }),
    ).not.toContainElement(popover());
  });

  it('opens every tier, with the answer confirmed, without one network request', async () => {
    const fetchSpy = createFakeFetch({ kind: 'throw' });
    const { user } = await openRoom({ fetch: fetchSpy });
    await openHints(user);
    await user.click(another());
    await user.click(another());
    await user.click(another());
    await user.click(
      screen.getByRole('button', { name: copy.hints.showAnswer }),
    );
    expect(fetchSpy.calls).toHaveLength(0);
  });

  it('reads the pins at the Cursor only: a pin made later is not counted', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 380);
    await pin(user, B);
    await scrubTo(user, 300);
    await openHints(user);
    await user.click(another());
    await user.click(another());
    await user.click(another());
    await user.click(
      screen.getByRole('button', { name: copy.hints.showAnswer }),
    );
    expect(popover().textContent).not.toContain(B);
  });
});
