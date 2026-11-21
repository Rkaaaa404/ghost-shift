import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WITNESS_NAMES, wallClock } from '../engine';
import { copy } from './copy';
import { caseDataFor } from './test-support/arbitraries';
import { accuse, openLayer, pin, scrubTo, section } from './test-support/layer';
import type { LayerUser } from './test-support/layer';

/** Investigation conveniences (Should 24.2 to 24.7), through the whole layer. */
// Each test scrubs and types key by key, so a loaded machine needs more than 5 s.
vi.setConfig({ testTimeout: 30_000 });

const data = caseDataFor();
const slider = (): HTMLElement =>
  screen.getByRole('slider', { name: copy.scrub.label });
const polite = (): string =>
  document.querySelector('[data-live="polite"]')?.textContent ?? '';

describe('Return to (Should 24.2)', () => {
  it('is hidden while the cursor is at the furthest second visited', async () => {
    await openLayer();
    expect(screen.queryByRole('button', { name: /^Return to/ })).toBeNull();
  });

  it('names the furthest second, marks it as a time the player chose, and jumps to it', async () => {
    const { user } = await openLayer();
    await scrubTo(user, 400);
    const button = screen.getByRole('button', {
      name: copy.returnTo(wallClock(660)),
    });
    expect(button.querySelector('time[data-player-time]')?.textContent).toBe(
      wallClock(660),
    );
    await user.click(button);
    expect(slider().getAttribute('aria-valuenow')).toBe('660');
    expect(screen.queryByRole('button', { name: /^Return to/ })).toBeNull();
    // Focus does not fall to the page when the button leaves.
    expect(document.activeElement).toBe(slider());
  });

  it('follows the furthest second as the player goes on, and not a later seek back', async () => {
    const { user } = await openLayer();
    await scrubTo(user, 800);
    await scrubTo(user, 100);
    await user.click(
      screen.getByRole('button', { name: copy.returnTo(wallClock(800)) }),
    );
    expect(slider().getAttribute('aria-valuenow')).toBe('800');
  });
});

describe('Testimony history (Should 24.3)', () => {
  const witnessPanel = (): HTMLElement => section(copy.h.witnesses);
  const testimony = (): HTMLElement => section(copy.h.testimony);
  const labelOf = (t: number): string =>
    copy.testimonyLabel(WITNESS_NAMES.belt, wallClock(t));

  async function askBeltAt(user: LayerUser, t: number): Promise<void> {
    await scrubTo(user, t);
    await user.click(
      within(witnessPanel()).getByRole('radio', { name: /The Belt/ }),
    );
    await user.click(
      within(witnessPanel()).getByRole('button', { name: copy.intent.observe }),
    );
    await within(testimony()).findByText(labelOf(t));
  }

  it('lists the last three answers newest first, each labelled with its cursor', async () => {
    const { user } = await openLayer();
    for (const t of [370, 371, 372, 373]) await askBeltAt(user, t);
    await waitFor(() =>
      expect(testimony().querySelectorAll('ol > li')).toHaveLength(3),
    );
    const items = [...testimony().querySelectorAll('ol > li')];
    expect(items.map((li) => li.querySelector('strong')?.textContent)).toEqual([
      labelOf(373),
      labelOf(372),
      labelOf(371),
    ]);
    // The oldest of the four is dropped.
    expect(testimony().textContent).not.toContain(labelOf(370));
  });

  it('hides each answer from a later time on its own, and shows it again on return', async () => {
    const { user } = await openLayer();
    for (const t of [370, 371, 372]) await askBeltAt(user, t);
    await scrubTo(user, 371);
    const items = [...testimony().querySelectorAll('ol > li')];
    expect(items).toHaveLength(3);
    // Newest (372) is hidden; 371 and 370 still show.
    expect(items[0]?.textContent).toBe(copy.testimony.hidden);
    expect(items[1]?.textContent).toContain(labelOf(371));
    expect(items[2]?.textContent).toContain(labelOf(370));
    expect(testimony().textContent).not.toContain(labelOf(372));

    await scrubTo(user, 370);
    const early = [...testimony().querySelectorAll('ol > li')];
    expect(early.map((li) => li.textContent === copy.testimony.hidden)).toEqual(
      [true, true, false],
    );
    await scrubTo(user, 372);
    expect(testimony().textContent).toContain(labelOf(372));
  });
});

describe('Reveal confirmation (Should 24.4)', () => {
  const verdict = (): HTMLElement => section(copy.h.verdict);
  const coroner = (): HTMLElement => section(copy.h.coroner);
  const reveal = (): HTMLElement =>
    within(verdict()).getByRole('button', { name: copy.reveal });

  it('asks first, and Cancel reveals nothing and returns focus to Reveal', async () => {
    const { user } = await openLayer();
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
    const { user } = await openLayer();
    await accuse(user, 'Motor overheated');
    await user.click(reveal());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(coroner().querySelector('ol')).toBeNull();
  });

  it('"Show it" reveals the report and moves focus to its heading', async () => {
    const { user } = await openLayer();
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

describe('Clear all pins (Should 24.5)', () => {
  const board = (): HTMLElement => section(copy.h.board);
  const clear = (): HTMLElement =>
    within(board()).getByRole('button', { name: copy.clearPins });

  it('is offered only while a pin exists', async () => {
    const { user } = await openLayer();
    expect(
      within(board()).queryByRole('button', { name: copy.clearPins }),
    ).toBeNull();
    await pin(user, 'EV-SPD-020100');
    expect(clear()).toBeInTheDocument();
  });

  it('asks first; Cancel keeps every pin', async () => {
    const { user } = await openLayer();
    await pin(user, 'EV-SPD-020100');
    await user.click(clear());
    expect(screen.getByText(copy.clearPinsConfirm)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(board()).getByText('EV-SPD-020100')).toBeInTheDocument();
  });

  it('empties the whole pin set, hidden pins included, and moves focus to the board heading', async () => {
    const { user } = await openLayer();
    await scrubTo(user, 380);
    await pin(user, 'EV-SPD-015620');
    await scrubTo(user, 370);
    await pin(user, 'EV-SPD-015610');
    await scrubTo(user, 371);
    await pin(user, 'EV-SPD-015611');
    await scrubTo(user, 370);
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
    const { user } = await openLayer();
    await scrubTo(user, 380);
    await pin(user, 'EV-SPD-015620');
    await scrubTo(user, 100);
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

describe('Keyboard pinning on trend charts (Should 24.6)', () => {
  const board = (): HTMLElement => section(copy.h.board);
  const picker = (): HTMLElement =>
    screen.getByRole('slider', { name: copy.trendPoint(copy.trend.VIB) });
  const entries = data.index.trend.VIB.entries;

  it('pins trend points with the keyboard alone', async () => {
    const { user } = await openLayer();
    picker().focus();
    // The picker starts at the newest point; the Pin control follows it in tab order.
    const last = entries[entries.length - 1];
    expect(picker()).toHaveAttribute(
      'aria-valuenow',
      String(entries.length - 1),
    );
    await user.keyboard('{Tab}{Enter}');
    expect(
      within(board()).getByText(last?.id ?? 'missing'),
    ).toBeInTheDocument();

    picker().focus();
    await user.keyboard('{Home}');
    expect(picker()).toHaveAttribute('aria-valuenow', '0');
    await user.keyboard('{Tab}{Enter}');
    expect(
      within(board()).getByText(entries[0]?.id ?? 'missing'),
    ).toBeInTheDocument();

    picker().focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}{ArrowRight}{PageUp}');
    expect(picker()).toHaveAttribute('aria-valuenow', '71');
    await user.keyboard('{Tab}{Enter}');
    const at71 = entries[71]?.id ?? 'missing';
    expect(at71).toMatch(/^EV-TRD-VIB-\d{4}$/);
    expect(within(board()).getByText(at71)).toBeInTheDocument();
  });

  it('stays within the series at both ends', async () => {
    const { user } = await openLayer();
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
    const { user } = await openLayer();
    picker().focus();
    await user.keyboard('{Tab}{Enter}');
    const id = entries[entries.length - 1]?.id ?? 'missing';
    await scrubTo(user, 0);
    expect(within(board()).getByText(id)).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: `Unpin ${id}` }).length,
    ).toBeGreaterThan(0);
  });
});

describe('Alarm crossing announcement (Should 24.7)', () => {
  const alarm = data.ledger.byId('EV-ALM-1');

  it('announces the alarm when a one-second step lands on it', async () => {
    const { user } = await openLayer();
    expect(alarm?.t).toBe(380);
    await scrubTo(user, 379);
    expect(polite()).not.toContain(alarm?.summary ?? 'missing');
    await user.keyboard('{ArrowRight}');
    expect(slider().getAttribute('aria-valuenow')).toBe('380');
    await waitFor(() => expect(polite()).toBe(alarm?.summary));
  });

  it('does not announce it for a ten-second step or a jump across it', async () => {
    const { user } = await openLayer();
    await scrubTo(user, 370);
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(slider().getAttribute('aria-valuenow')).toBe('380');
    expect(polite()).not.toContain(alarm?.summary ?? 'missing');
    await scrubTo(user, 390);
    expect(polite()).not.toContain(alarm?.summary ?? 'missing');
  });

  it('does not announce it when stepping back off it, and drops it when the cursor goes before it', async () => {
    const { user } = await openLayer();
    await scrubTo(user, 379);
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(polite()).toBe(alarm?.summary));
    await user.keyboard('{ArrowLeft}');
    expect(slider().getAttribute('aria-valuenow')).toBe('379');
    await waitFor(() => expect(polite()).toBe(''));
  });
});
