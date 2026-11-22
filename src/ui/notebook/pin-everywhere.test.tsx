import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import { caseDataFor } from '../test-support/arbitraries';
import { openPage, openRoom } from '../test-support/room';
import type { RoomUser } from '../test-support/room';

/**
 * A Pin_Control wherever the room shows a pinnable entry (12.4), and every one
 * of them changes the same Pin_Set (12.5): the Machine_Card, the
 * Under_The_Hood readouts, the Evidence_Chips, the alarm-log Printouts, the
 * shift-note Printouts and the Evidence_Detail. Default seed, Cursor 660.
 */

const data = caseDataFor();
const CURSOR = 660;
const alarmId = data.index.logRowsUpTo(CURSOR)[0]?.id ?? 'missing';
const noteId = data.index.notesUpTo(CURSOR)[0]?.id ?? 'missing';
const hoodId = data.index.sampleAt('CUR', CURSOR)?.id ?? 'missing';
const cardId = data.index.sampleAt('SPD', CURSOR)?.id ?? 'missing';

/** Tab label "Clues (n)": the number of Visible_Pins. */
function clueCount(): number {
  const tab = screen.getByRole('tab', { name: /^Clues \(\d+\)$/ });
  return Number(/\((\d+)\)/.exec(tab.textContent ?? '')?.[1]);
}

/** Pin_Set as the Objective_Tracker reports it, "Clues: n". */
function trackerCount(): number {
  const tracker = screen.getByRole('group', { name: /Clues: \d+/ });
  return Number(
    /Clues: (\d+)/.exec(tracker.getAttribute('aria-label') ?? '')?.[1],
  );
}

interface Place {
  name: string;
  id: string;
  /** Opens the place and returns the Pin_Control in it. */
  find: (user: RoomUser) => Promise<HTMLElement>;
  /** Leaves the place open in a state where the Notebook tabs can be read. */
  leave?: (user: RoomUser) => Promise<void>;
}

/** Asks The Belt at 660 and returns one chip's ID with the exchange that shows it. */
async function askBelt(user: RoomUser): Promise<HTMLElement> {
  await openPage(user, 'witnesses');
  await user.click(screen.getByRole('radio', { name: /The Belt/ }));
  await user.click(screen.getByRole('button', { name: copy.intent.observe }));
  const log = screen
    .getByRole('heading', { name: copy.h.testimony })
    .closest('section') as HTMLElement;
  await waitFor(() =>
    expect(log.querySelectorAll('.gs-chip').length).toBeGreaterThan(0),
  );
  return log;
}

const chipId = (chip: Element): string =>
  /EV-[A-Z]+-[\w-]+/.exec(chip.textContent ?? '')?.[0] ?? 'missing';

const PLACES: readonly Place[] = [
  {
    name: 'a Machine_Card',
    id: cardId,
    find: async (user) => {
      await openPage(user, 'machines');
      const card = screen.getByRole('article', { name: /Belt speed/ });
      return within(card).getByRole('button', { name: `Pin ${cardId}` });
    },
  },
  {
    name: 'an Under_The_Hood readout',
    id: hoodId,
    find: async (user) => {
      await openPage(user, 'machines');
      const toggle = screen.getByRole('button', {
        name: copy.machines.underTheHood,
      });
      if (toggle.getAttribute('aria-expanded') !== 'true') {
        await user.click(toggle);
      }
      const hood = toggle.parentElement as HTMLElement;
      return within(hood).getByRole('button', { name: `Pin ${hoodId}` });
    },
  },
  {
    name: 'an Evidence_Chip',
    id: 'chip',
    find: async (user) => {
      const log = await askBelt(user);
      const chip = log.querySelector('.gs-chip') as HTMLElement;
      return within(chip).getByRole('button', {
        name: `Pin ${chipId(chip)}`,
      });
    },
  },
  {
    name: 'an alarm-log Printout',
    id: alarmId,
    find: async (user) => {
      await openPage(user, 'clues');
      const printouts = document.querySelector(
        '.gs-log-printouts',
      ) as HTMLElement;
      return within(printouts).getByRole('button', { name: `Pin ${alarmId}` });
    },
  },
  {
    name: 'a shift-note Printout',
    id: noteId,
    find: async (user) => {
      await openPage(user, 'clues');
      const notes = document.querySelector('.gs-printouts .gs-notes');
      return within(notes as HTMLElement).getByRole('button', {
        name: `Pin ${noteId}`,
      });
    },
  },
  {
    name: 'the Evidence_Detail',
    id: 'detail',
    find: async (user) => {
      const log = await askBelt(user);
      const chip = log.querySelector('.gs-chip') as HTMLElement;
      await user.click(
        within(chip).getByRole('button', {
          name: /^The Belt, \d\d:\d\d:\d\d$/,
        }),
      );
      const dialog = screen.getByRole('dialog');
      return within(dialog).getByRole('button', { name: /^Pin EV-/ });
    },
    leave: async (user) => {
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
    },
  },
];

describe('a Pin_Control wherever an entry can be pinned (12.4, 12.5)', () => {
  it('has real entries to pin at 660 in every place', () => {
    for (const id of [cardId, hoodId, alarmId, noteId]) {
      expect(data.index.isVisible(id, CURSOR), id).toBe(true);
    }
  });

  for (const place of PLACES) {
    it(`${place.name} pins into the one Pin_Set, and unpins from it`, async () => {
      const { user } = await openRoom();
      expect(trackerCount()).toBe(0);
      const control = await place.find(user);
      expect(control).toHaveAttribute('aria-pressed', 'false');
      const id = /^Pin (.+)$/.exec(
        control.getAttribute('aria-label') ?? '',
      )?.[1];
      expect(id, 'the control names an evidence ID').toMatch(/^EV-/);
      if (place.id !== 'chip' && place.id !== 'detail') {
        expect(id).toBe(place.id);
      }

      await user.click(control);
      // The same control now unpins; other places showing this ID flip with it.
      expect(control).toHaveAttribute('aria-pressed', 'true');
      expect(control).toHaveAccessibleName(`Unpin ${id}`);
      await place.leave?.(user);
      expect(clueCount()).toBe(1);
      expect(trackerCount()).toBe(1);

      // The one Pin_Set: the entry is on the clue board, and unpinning there clears this place too.
      await openPage(user, 'clues');
      const board = screen
        .getByRole('heading', { name: copy.h.board })
        .closest('section') as HTMLElement;
      expect(within(board).getByText(id as string)).toBeInTheDocument();
      await user.click(
        within(board).getByRole('button', { name: `Unpin ${id}` }),
      );
      expect(clueCount()).toBe(0);
      expect(trackerCount()).toBe(0);
      expect(screen.queryByRole('button', { name: `Unpin ${id}` })).toBeNull();
    });
  }

  it('pins two different places and counts each ID once', async () => {
    const { user } = await openRoom();
    await user.click(await PLACES[0]!.find(user));
    // The same sample pinned from the Under_The_Hood table is a different ID, so it adds one.
    await user.click(await PLACES[1]!.find(user));
    expect(clueCount()).toBe(2);
    expect(trackerCount()).toBe(2);
    // Pinning an ID already in the Pin_Set from another place is an unpin, not a second copy.
    await openPage(user, 'machines');
    const hood = screen.getByRole('button', {
      name: copy.machines.underTheHood,
    }).parentElement as HTMLElement;
    await user.click(
      within(hood).getByRole('button', { name: `Unpin ${hoodId}` }),
    );
    expect(clueCount()).toBe(1);
    await user.click(
      within(
        screen.getByRole('article', { name: /Current|Motor current/ }),
      ).getByRole('button', { name: `Pin ${hoodId}` }),
    );
    expect(clueCount()).toBe(2);
  });
});
