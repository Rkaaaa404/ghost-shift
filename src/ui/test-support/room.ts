import { act, screen, within } from '@testing-library/react';
import { expect } from 'vitest';
import { WITNESS_NAMES } from '../../engine';
import type { Witness } from '../../sim';
import { copy } from '../copy';
import type { GuideProgress, NotebookPage } from '../state/state';
import { defaultLedger } from './ledgers';
import { createFakeFetch } from './fake-fetch';
import type { FakeFetch } from './fake-fetch';
import { memoryOnboarding, memoryPreferences, renderApp } from './render';
import type { RenderAppOptions } from './render';

export type RoomUser = ReturnType<typeof renderApp>['user'];

/** The Page tab names, in the Notebook's own words. */
const TAB_NAMES: Readonly<Record<NotebookPage, string | RegExp>> = {
  clues: /^Clues \(/,
  accuse: copy.notebook.accuse,
};

/**
 * Renders the app with Séance offline on (by default), dismisses the Cold_Open
 * and waits for the Room_Screen. Both modes start from a fresh Guide_Progress
 * store, so the guide starts at step 1. `guide: 'skip'` (the default) then
 * presses "Skip guide" in the room, so no foreman note is running and focus is
 * on Play/Pause; `'run'` leaves the guide running. The Notebook is closed, as
 * in a real first visit.
 */
export async function openRoom(
  options: {
    offline?: boolean;
    guide?: 'skip' | 'run';
    /** Starts from this stored Guide_Progress and skips nothing. */
    progress?: GuideProgress;
    fetch?: FakeFetch;
    sceneLoader?: () => Promise<unknown>;
    audio?: RenderAppOptions['audio'];
    reduceEffects?: RenderAppOptions['reduceEffects'];
    view3d?: RenderAppOptions['view3d'];
    notebookPage?: RenderAppOptions['notebookPage'];
    underTheHood?: RenderAppOptions['underTheHood'];
    ticker?: RenderAppOptions['ticker'];
  } = {},
) {
  const utils = renderApp({
    preferences: memoryPreferences(options.offline ?? true),
    onboarding: memoryOnboarding(options.progress),
    fetch: options.fetch ?? createFakeFetch({ kind: 'throw' }),
    ...(options.sceneLoader === undefined
      ? {}
      : { sceneLoader: options.sceneLoader }),
    ...(options.audio === undefined ? {} : { audio: options.audio }),
    ...(options.reduceEffects === undefined
      ? {}
      : { reduceEffects: options.reduceEffects }),
    ...(options.view3d === undefined ? {} : { view3d: options.view3d }),
    ...(options.notebookPage === undefined
      ? {}
      : { notebookPage: options.notebookPage }),
    ...(options.underTheHood === undefined
      ? {}
      : { underTheHood: options.underTheHood }),
    ...(options.ticker === undefined ? {} : { ticker: options.ticker }),
  });
  await utils.user.keyboard('{Enter}');
  await screen.findByRole('slider', { name: copy.scrub.label });
  if (options.progress === undefined && (options.guide ?? 'skip') === 'skip') {
    await utils.user.click(
      screen.getByRole('button', { name: copy.foreman.skip }),
    );
  }
  return utils;
}

/** Opens the Notebook if it is closed, then the named Page. */
export async function openPage(
  user: RoomUser,
  page: NotebookPage,
): Promise<void> {
  if (screen.queryByRole('tablist', { name: copy.room.notebook }) === null) {
    await user.click(
      screen.getByRole('button', { name: copy.room.notebook, expanded: false }),
    );
  }
  const tab = screen.getByRole('tab', { name: TAB_NAMES[page] });
  if (tab.getAttribute('aria-selected') !== 'true') await user.click(tab);
  expect(
    screen
      .getByRole('tab', { name: TAB_NAMES[page] })
      .getAttribute('aria-selected'),
  ).toBe('true');
}

/** Moves the cursor to `t` on the Track with the keyboard only (Home, then Page Up, Shift+Right and Right). */
export async function scrubTo(user: RoomUser, t: number): Promise<void> {
  const slider = screen.getByRole('slider', { name: copy.scrub.label });
  act(() => slider.focus());
  await user.keyboard('{Home}');
  let c = 0;
  while (t - c >= 60) {
    await user.keyboard('{PageUp}');
    c += 60;
  }
  while (t - c >= 10) {
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    c += 10;
  }
  while (t > c) {
    await user.keyboard('{ArrowRight}');
    c += 1;
  }
  expect(slider.getAttribute('aria-valuenow')).toBe(String(t));
}

/**
 * The panel section with the given heading: the section that the heading names.
 * A Page heading may repeat the text of its panel's heading ("Incident report"),
 * and only the panel's heading names a section.
 */
export function section(heading: string): HTMLElement {
  for (const h of screen.getAllByRole('heading', { name: heading })) {
    const owner = h.closest('section');
    if (owner !== null && owner.getAttribute('aria-labelledby') === h.id) {
      return owner;
    }
  }
  throw new Error(`No section is named by a heading "${heading}"`);
}
/**
 * Pins an entry through its first visible Pin control. When none is visible,
 * it opens the Witness_Sheet of the entry's witness (the readings and shift
 * notes), and then the Clues page (the alarm and note Printouts), where the
 * controls for case evidence live.
 */
export async function pin(user: RoomUser, id: string): Promise<void> {
  const find = (): HTMLElement | undefined =>
    screen.queryAllByRole('button', { name: `Pin ${id}` })[0];
  if (find() === undefined) {
    const witness = defaultLedger().byId(id)?.witness;
    if (witness !== undefined) await openWitness(user, witness);
  }
  if (find() === undefined) await openPage(user, 'clues');
  const button = find();
  if (button === undefined) throw new Error(`No Pin control for ${id}`);
  await user.click(button);
}
/** Opens the Menu from its button when it is closed, and returns its dialog. */
export async function openMenu(user: RoomUser): Promise<HTMLElement> {
  const button = screen.getByRole('button', { name: copy.room.menu });
  if (button.getAttribute('aria-expanded') !== 'true') await user.click(button);
  return screen.getByRole('dialog', { name: copy.room.menu });
}

/** Opens the Menu, then chooses the item with the given name (1.4). */
export async function openFromMenu(
  user: RoomUser,
  name: string,
): Promise<void> {
  const menu = await openMenu(user);
  await user.click(within(menu).getByRole('button', { name }));
}

/** On the Accuse page: chooses a hypothesis by its label and presses Accuse. */
export async function accuse(user: RoomUser, label: string): Promise<void> {
  await openPage(user, 'accuse');
  const page = screen.getByRole('tabpanel');
  await user.click(within(page).getByRole('radio', { name: label }));
  await user.click(
    within(page).getByRole('button', { name: copy.accuse.button }),
  );
}

/** Opens the Hint popover from the Menu when it is closed (1.4). */
export async function openHintPopover(user: RoomUser): Promise<void> {
  if (screen.queryByRole('dialog', { name: copy.hints.heading }) === null) {
    await openFromMenu(user, copy.menu.hint);
  }
}

/**
 * Opens the Hint popover and presses "Another hint" until `tier` tiers are
 * open; tier 3 goes through the confirmation dialog, as a player does (R10).
 * Stops early when the popover offers no further tier.
 */
export async function openHintTier(
  user: RoomUser,
  tier: 1 | 2 | 3,
): Promise<void> {
  await openHintPopover(user);
  for (let i = 0; i < tier; i += 1) {
    const another = screen.queryByRole('button', { name: copy.hints.another });
    if (another === null) break;
    await user.click(another);
    const answer = screen.queryByRole('button', {
      name: copy.hints.showAnswer,
    });
    if (answer !== null) await user.click(answer);
  }
}

/**
 * Presses a Foreman_Note button: the primary one ("Got it" at step 1, "Close
 * guide" on the closing note) or "Skip guide". Does nothing when the button is
 * not on screen.
 */
export async function pressForeman(
  user: RoomUser,
  which: 'primary' | 'skip',
): Promise<void> {
  const names =
    which === 'skip'
      ? [copy.foreman.skip]
      : [copy.foreman.gotIt, copy.foreman.close];
  for (const name of names) {
    const button = screen.queryByRole('button', { name });
    if (button !== null) {
      await user.click(button);
      return;
    }
  }
}

/**
 * Opens a witness's Witness_Sheet from its Room_Witness_Control (room-simplification
 * 3.1). It focuses the control (a scene Witness_List button or a Backdrop Hotspot),
 * then presses Enter, which is the keyboard activation of a button.
 */
export async function openWitness(
  user: RoomUser,
  witness: Witness,
): Promise<void> {
  const control = document.querySelector<HTMLElement>(
    `[data-gs-witness="${witness}"], [data-gs-scene-witness="${witness}"]`,
  );
  if (control === null) throw new Error(`No room control for ${witness}`);
  act(() => control.focus());
  await user.keyboard('{Enter}');
}

/** The Witness_Sheet of one witness: the region named for it (room-simplification 3.2). */
export function sheet(witness: Witness): HTMLElement {
  return screen.getByRole('region', {
    name: copy.witness.region(WITNESS_NAMES[witness]),
  });
}
