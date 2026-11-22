import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { wallClock } from '../../engine';
import { copy } from '../copy';
import { caseDataFor } from '../test-support/arbitraries';
import { fakeTicker } from '../test-support/ticker';
import { contrastRatio } from '../theme/contrast';
import { TOKENS } from '../theme/tokens';
import {
  accuse,
  openPage,
  openRoom,
  pin,
  scrubTo,
  section,
} from '../test-support/room';
import type { RoomUser } from '../test-support/room';

/** Investigation conveniences (Should 24.2 to 24.7), through the whole room. */
// Each test scrubs and types key by key, so a loaded machine needs more than 5 s.
vi.setConfig({ testTimeout: 30_000 });

const data = caseDataFor();
const slider = (): HTMLElement =>
  screen.getByRole('slider', { name: copy.scrub.label });
const polite = (): string =>
  document.querySelector('[data-live="polite"]')?.textContent ?? '';
const deck = (): HTMLElement =>
  screen.getByRole('region', { name: copy.deck.heading });

/** Pins an entry from its Machine_Card, the place a sample's Pin_Control lives. */
async function pinFromMachines(user: RoomUser, id: string): Promise<void> {
  await openPage(user, 'machines');
  await pin(user, id);
}

describe('Jump to Known_End (replaces Return to, Should 24.2; 5.6, R3)', () => {
  const jump = (name: string | RegExp): HTMLElement =>
    within(deck()).getByRole('button', { name });

  it('is disabled while the cursor is at the furthest second visited', async () => {
    await openRoom();
    expect(jump(/^Jump to/)).toBeDisabled();
  });

  it('names the furthest second, marks it as a time the player chose, and jumps to it', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 400);
    const button = jump(copy.deck.jumpTo(wallClock(660)));
    expect(button).toBeEnabled();
    expect(button.querySelector('time[data-player-time]')?.textContent).toBe(
      wallClock(660),
    );
    await user.click(button);
    expect(slider().getAttribute('aria-valuenow')).toBe('660');
    // The button stays in the deck and is disabled again; focus moves to the Track instead of falling to the page.
    expect(jump(/^Jump to/)).toBeDisabled();
    expect(document.activeElement).toBe(slider());
  });

  it('follows the furthest second as the player goes on, and not a later seek back', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 800);
    await scrubTo(user, 100);
    await user.click(jump(copy.deck.jumpTo(wallClock(800))));
    expect(slider().getAttribute('aria-valuenow')).toBe('800');
  });
});

describe('Conversation_Log history (replaces Testimony history, Should 24.3; 11.6, 11.7)', () => {
  const witnessPanel = (): HTMLElement => section(copy.h.witnesses);
  const testimony = (): HTMLElement => section(copy.h.testimony);
  const askedAt = (t: number): string =>
    copy.conversation.askedAt(wallClock(t));
  const exchanges = (): HTMLElement[] =>
    Array.from(testimony().querySelectorAll<HTMLElement>('ol > li'));

  async function askBeltAt(user: RoomUser, t: number): Promise<void> {
    await scrubTo(user, t);
    await user.click(
      within(witnessPanel()).getByRole('radio', { name: /The Belt/ }),
    );
    await user.click(
      within(witnessPanel()).getByRole('button', { name: copy.intent.observe }),
    );
    await within(testimony()).findByText(askedAt(t));
  }

  it('lists every answer so far oldest first, each labelled with its cursor', async () => {
    const { user } = await openRoom();
    await openPage(user, 'witnesses');
    for (const t of [370, 371, 372, 373]) await askBeltAt(user, t);
    await waitFor(() => expect(exchanges()).toHaveLength(4));
    // Four answers all stay: the log keeps up to 20 per witness (11.7), and the old cap of three no longer applies.
    expect(
      exchanges().map((li) => li.querySelector('.gs-muted')?.textContent),
    ).toEqual([370, 371, 372, 373].map(askedAt));
    for (const li of exchanges()) {
      expect(
        within(li).getByText(copy.intent.observe),
        'each exchange shows its question',
      ).toBeDefined();
    }
  });

  it('hides later answers behind one marker, and shows them again on return', async () => {
    const { user } = await openRoom();
    await openPage(user, 'witnesses');
    for (const t of [370, 371, 372]) await askBeltAt(user, t);
    await scrubTo(user, 371);
    // 372 is later than the cursor: one marker replaces it and shows nothing from it.
    expect(exchanges().map((li) => li.textContent)).toEqual([
      expect.stringContaining(askedAt(370)),
      expect.stringContaining(askedAt(371)),
      copy.conversation.hidden,
    ]);
    expect(testimony().textContent).not.toContain(askedAt(372));

    await scrubTo(user, 370);
    expect(exchanges().map((li) => li.textContent)).toEqual([
      expect.stringContaining(askedAt(370)),
      copy.conversation.hidden,
    ]);
    // One marker for both later answers, not one per answer.
    expect(
      testimony().textContent?.split(copy.conversation.hidden).length,
    ).toBe(2);
    expect(testimony().textContent).not.toContain(askedAt(371));
    expect(testimony().textContent).not.toContain(askedAt(372));

    await scrubTo(user, 372);
    expect(testimony().textContent).toContain(askedAt(372));
    expect(exchanges()).toHaveLength(3);
  });
});

describe('Reveal confirmation (Should 24.4), on the Accuse page', () => {
  const verdict = (): HTMLElement => section(copy.h.verdict);
  const coroner = (): HTMLElement => section(copy.h.coroner);
  const reveal = (): HTMLElement =>
    within(verdict()).getByRole('button', { name: copy.reveal });

  it('asks first, and Cancel reveals nothing and returns focus to Reveal', async () => {
    const { user } = await openRoom();
    await accuse(user, 'Motor overheated');
    await user.click(reveal());
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(copy.revealConfirm)).toBeInTheDocument();
    expect(coroner().querySelector('ol')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: copy.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(coroner().querySelector('ol')).toBeNull();
    expect(document.activeElement).toBe(reveal());
  });

  it('Escape cancels too', async () => {
    const { user } = await openRoom();
    await accuse(user, 'Motor overheated');
    await user.click(reveal());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(coroner().querySelector('ol')).toBeNull();
    // Escape closed the confirmation only, not the Notebook behind it (D20).
    expect(
      screen.getByRole('region', { name: copy.room.notebook }),
    ).toBeInTheDocument();
  });

  it('"Show it" reveals the report and moves focus to its heading', async () => {
    const { user } = await openRoom();
    await accuse(user, 'Motor overheated');
    await user.click(reveal());
    await user.click(
      screen.getByRole('button', { name: copy.revealConfirmButton }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(coroner()).getByText(copy.coroner.reference)).toBeDefined();
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: copy.h.coroner }),
    );
  });
});

describe('Clear all pins (Should 24.5), on the Clues page', () => {
  const board = (): HTMLElement => section(copy.h.board);
  const clear = (): HTMLElement =>
    within(board()).getByRole('button', { name: copy.clearPins });

  it('is offered only while a pin exists', async () => {
    const { user } = await openRoom();
    await openPage(user, 'clues');
    expect(
      within(board()).queryByRole('button', { name: copy.clearPins }),
    ).toBeNull();
    await pinFromMachines(user, 'EV-SPD-020100');
    await openPage(user, 'clues');
    expect(clear()).toBeInTheDocument();
  });

  it('asks first; Cancel keeps every pin', async () => {
    const { user } = await openRoom();
    await pinFromMachines(user, 'EV-SPD-020100');
    await openPage(user, 'clues');
    await user.click(clear());
    expect(screen.getByText(copy.clearPinsConfirm)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(board()).getByText('EV-SPD-020100')).toBeInTheDocument();
  });

  it('empties the whole pin set, hidden pins included, and moves focus to the board heading', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 380);
    await pinFromMachines(user, 'EV-SPD-015620');
    await scrubTo(user, 370);
    await pinFromMachines(user, 'EV-SPD-015610');
    await scrubTo(user, 371);
    await pinFromMachines(user, 'EV-SPD-015611');
    await scrubTo(user, 370);
    await openPage(user, 'clues');
    expect(board().textContent).toContain(copy.hiddenPins(2, wallClock(370)));
    await user.click(clear());
    await user.click(
      screen.getByRole('button', { name: copy.clearPinsConfirmButton }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(board().textContent).toContain(copy.board.empty);
    expect(board().textContent).not.toContain('pin(s) hidden');
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: copy.h.board }),
    );
    // The hidden pins are gone for good: nothing returns at 380.
    await scrubTo(user, 380);
    expect(board().textContent).toContain(copy.board.empty);
    expect(board().querySelectorAll('li')).toHaveLength(0);
  });

  it('clears a pin that is hidden only, so the button is still offered', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 380);
    await pinFromMachines(user, 'EV-SPD-015620');
    await scrubTo(user, 100);
    await openPage(user, 'clues');
    expect(board().textContent).toContain(copy.hiddenPins(1, wallClock(100)));
    await user.click(clear());
    await user.click(
      screen.getByRole('button', { name: copy.clearPinsConfirmButton }),
    );
    expect(board().textContent).not.toContain('pin(s) hidden');
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: copy.h.board }),
    );
  });
});

describe('Keyboard pinning on trend charts (Should 24.6), under "Last 8 hours" on the Machines page', () => {
  const board = (): HTMLElement => section(copy.h.board);
  const picker = (): HTMLElement =>
    screen.getByRole('slider', { name: copy.trendPoint(copy.trend.VIB) });
  const entries = data.index.trend.VIB.entries;

  /** The Machines page with the Vibration card's "Last 8 hours" open; the card keeps it only while mounted. */
  async function openVibrationTrend(user: RoomUser): Promise<void> {
    await openPage(user, 'machines');
    const card = screen.getByRole('article', { name: /Vibration/ });
    const toggle = within(card).getByRole('button', {
      name: copy.machines.last8h,
    });
    if (toggle.getAttribute('aria-expanded') !== 'true') {
      await user.click(toggle);
    }
    expect(picker()).toBeInTheDocument();
  }

  it('pins trend points with the keyboard alone', async () => {
    const { user } = await openRoom();
    await openVibrationTrend(user);
    picker().focus();
    // The picker starts at the newest point; the Pin control follows it in tab order.
    const last = entries[entries.length - 1];
    expect(picker()).toHaveAttribute(
      'aria-valuenow',
      String(entries.length - 1),
    );
    await user.keyboard('{Tab}{Enter}');
    expect(
      screen.getByRole('button', { name: `Unpin ${last?.id ?? 'missing'}` }),
    ).toBeInTheDocument();

    picker().focus();
    await user.keyboard('{Home}');
    expect(picker()).toHaveAttribute('aria-valuenow', '0');
    await user.keyboard('{Tab}{Enter}');
    expect(
      screen.getByRole('button', {
        name: `Unpin ${entries[0]?.id ?? 'missing'}`,
      }),
    ).toBeInTheDocument();

    picker().focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}{ArrowRight}{PageUp}');
    expect(picker()).toHaveAttribute('aria-valuenow', '71');
    await user.keyboard('{Tab}{Enter}');
    const at71 = entries[71]?.id ?? 'missing';
    expect(at71).toMatch(/^EV-TRD-VIB-\d{4}$/);
    expect(
      screen.getByRole('button', { name: `Unpin ${at71}` }),
    ).toBeInTheDocument();

    // All three are on the clue board.
    await openPage(user, 'clues');
    for (const id of [last?.id, entries[0]?.id, at71]) {
      expect(within(board()).getByText(id ?? 'missing')).toBeInTheDocument();
    }
  });

  it('stays within the series at both ends', async () => {
    const { user } = await openRoom();
    await openVibrationTrend(user);
    picker().focus();
    await user.keyboard('{End}{ArrowRight}{PageUp}');
    expect(picker()).toHaveAttribute(
      'aria-valuenow',
      String(entries.length - 1),
    );
    await user.keyboard('{Home}{ArrowLeft}{PageDown}');
    expect(picker()).toHaveAttribute('aria-valuenow', '0');
  });

  it('unpins from the same control, and the trend points stay pinned at any cursor', async () => {
    const { user } = await openRoom();
    await openVibrationTrend(user);
    picker().focus();
    await user.keyboard('{Tab}{Enter}');
    const id = entries[entries.length - 1]?.id ?? 'missing';
    await scrubTo(user, 0);
    await openPage(user, 'clues');
    expect(within(board()).getByText(id)).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: `Unpin ${id}` }).length,
    ).toBeGreaterThan(0);
    // The same control unpins it.
    await user.click(
      within(board()).getAllByRole('button', { name: `Unpin ${id}` })[0] ??
        document.body,
    );
    expect(within(board()).queryByText(id)).toBeNull();
  });
});

describe('Alarm crossing announcement (Should 24.7)', () => {
  const alarm = data.ledger.byId('EV-ALM-1');

  it('announces the alarm when a one-second step lands on it', async () => {
    const { user } = await openRoom();
    expect(alarm?.t).toBe(380);
    await scrubTo(user, 379);
    expect(polite()).not.toContain(alarm?.summary ?? 'missing');
    await user.keyboard('{ArrowRight}');
    expect(slider().getAttribute('aria-valuenow')).toBe('380');
    await waitFor(() => expect(polite()).toBe(alarm?.summary));
  });

  it('does not announce it for a ten-second step or a jump across it', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 370);
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(slider().getAttribute('aria-valuenow')).toBe('380');
    expect(polite()).not.toContain(alarm?.summary ?? 'missing');
    await scrubTo(user, 390);
    expect(polite()).not.toContain(alarm?.summary ?? 'missing');
  });

  it('does not announce it when stepping back off it, and drops it when the cursor goes before it', async () => {
    const { user } = await openRoom();
    await scrubTo(user, 379);
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(polite()).toBe(alarm?.summary));
    await user.keyboard('{ArrowLeft}');
    expect(slider().getAttribute('aria-valuenow')).toBe('379');
    await waitFor(() => expect(polite()).toBe(''));
  });
});

describe('Guide dim layer (Should 32.2)', () => {
  const room = (): HTMLElement =>
    screen.getByRole('main', { name: copy.room.title });
  const css = readFileSync(
    join(process.cwd(), 'src/ui/theme/app.css'),
    'utf8',
  ).replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (selector: string): string => {
    const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(
      (m) => (m[1] as string).trim() === selector,
    );
    if (found === undefined) throw new Error(`no rule for ${selector}`);
    return found[2] as string;
  };

  it('is on while a Guide_Step runs and off once the guide is skipped', async () => {
    const { user } = await openRoom({ guide: 'run' });
    expect(room()).toHaveClass('gs-guide-dim');
    await user.click(screen.getByRole('button', { name: copy.foreman.skip }));
    expect(room()).not.toHaveClass('gs-guide-dim');
  });

  it('is absent under reduced motion, whether the OS or the Reduce effects switch asks for it', async () => {
    const { user } = await openRoom({ guide: 'run' });
    expect(room()).toHaveClass('gs-guide-dim');
    await user.click(screen.getByRole('button', { name: copy.room.menu }));
    const menu = screen.getByRole('dialog', { name: copy.room.menu });
    await user.click(
      within(menu).getByRole('switch', { name: copy.reduceEffects }),
    );
    expect(room()).not.toHaveClass('gs-guide-dim');
    await user.click(
      within(menu).getByRole('switch', { name: copy.reduceEffects }),
    );
    expect(room()).toHaveClass('gs-guide-dim');
    cleanup();

    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    try {
      await openRoom({ guide: 'run' });
      expect(room()).not.toHaveClass('gs-guide-dim');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('leaves every control operable behind the dim layer', async () => {
    const { user } = await openRoom({ guide: 'run', ticker: fakeTicker() });
    expect(room()).toHaveClass('gs-guide-dim');
    // A Hotspot in the dimmed room, a deck control and the Notebook button all work.
    await user.click(
      screen.getByRole('button', { name: /^The Belt, conveyor belt/ }),
    );
    expect(screen.getByRole('tab', { name: /^Witnesses:/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(screen.getByRole('button', { name: /Play/ }));
    expect(screen.getByRole('button', { name: /Pause/ })).toBeInTheDocument();
  });

  it('is a static layer that takes no pointer events', () => {
    const body = rule('.gs-room-view.gs-guide-dim::before');
    expect(body).toMatch(/pointer-events:\s*none/);
    expect(body).toMatch(/background:\s*var\(--gs-bg\)/);
    expect(body).toMatch(/opacity:\s*0\.4\b/);
    expect(body).not.toMatch(/animation|transition/);
    expect(body).not.toMatch(/z-index/);
  });

  it('keeps room text at 4.5:1 or better under the layer (investigation-ui 17.2)', () => {
    const o = Number(
      /opacity:\s*([0-9.]+)/.exec(
        rule('.gs-room-view.gs-guide-dim::before'),
      )?.[1],
    );
    const under = (hex: string): string =>
      `#${[1, 3, 5]
        .map((i) =>
          Math.round(
            Number.parseInt(hex.slice(i, i + 2), 16) * (1 - o) +
              Number.parseInt(TOKENS.bg.slice(i, i + 2), 16) * o,
          )
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')}`;
    // The Hotspot tag and the Witness_List button text on their raised background.
    expect(
      contrastRatio(under(TOKENS.text), under(TOKENS.raised)),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(under(TOKENS.text), under(TOKENS.panel)),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
