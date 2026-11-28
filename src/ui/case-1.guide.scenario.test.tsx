import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy } from './copy';
import {
  memoryOnboarding,
  memoryPreferences,
  renderApp,
} from './test-support/render';
import { openWitness, section } from './test-support/room';
import { fakeTicker } from './test-support/ticker';

type User = ReturnType<typeof renderApp>['user'];

const MAX_TABS = 300;

beforeEach(() => {
  // The shed falls back to the 2D Backdrop: no WebGL.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    (() => null) as never,
  );
  // Time passes by the test's own `advanceTimersByTime`; typing still resolves.
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function hasName(el: Element | null, name: string, role?: string): boolean {
  if (el === null) return false;
  if (role !== undefined && el.getAttribute('role') !== role) return false;
  try {
    expect(el).toHaveAccessibleName(name);
    return true;
  } catch {
    return false;
  }
}

/** Presses Tab until the focused element has this accessible name (and role, when given). */
async function tabTo(
  user: User,
  name: string,
  role?: string,
): Promise<HTMLElement> {
  for (let presses = 0; presses < MAX_TABS; presses += 1) {
    await user.tab();
    if (hasName(document.activeElement, name, role)) {
      return document.activeElement as HTMLElement;
    }
  }
  throw new Error(`No element named "${name}" within ${MAX_TABS} Tabs`);
}

async function press(user: User, key: string, times: number): Promise<void> {
  for (let i = 0; i < times; i += 1) await user.keyboard(key);
}

const slider = (): HTMLElement =>
  screen.getByRole('slider', { name: copy.scrub.label });
const cursor = (): number => Number(slider().getAttribute('aria-valuenow'));
const note = (): HTMLElement =>
  screen.getByRole('complementary', { name: copy.foreman.region });
const expectLead = (n: number): void => {
  expect(within(note()).getByText(copy.foreman.counter(n))).toBeDefined();
};

/** Opens the Notebook if it is closed (its button toggles it), then selects the Accuse tab by keyboard. */
async function openAccuseTab(user: User): Promise<void> {
  if (screen.queryByRole('tablist', { name: copy.room.notebook }) === null) {
    await tabTo(user, copy.room.notebook);
    await user.keyboard('{Enter}');
    await user.keyboard('{End}');
  } else {
    // The open tab list keeps only its selected tab in the Tab order; focus it, then End.
    act(() => screen.getByRole('tab', { selected: true }).focus());
    await user.keyboard('{End}');
  }
  expect(document.activeElement).toHaveAccessibleName(copy.notebook.accuse);
}

/** Chooses a cause by keyboard: focus the group's tab stop, then arrow to the cause. */
async function chooseCause(user: User, label: string): Promise<void> {
  const radios = screen.getAllByRole('radio');
  const stop = radios.findIndex((r) => r.tabIndex === 0);
  const target = radios.findIndex((r) => hasName(r, label));
  expect(target).toBeGreaterThanOrEqual(0);
  act(() => radios[stop]?.focus());
  if (target === stop) {
    await user.keyboard('{Enter}');
  } else {
    const key = target > stop ? '{ArrowRight}' : '{ArrowLeft}';
    await press(user, key, Math.abs(target - stop));
  }
  expect(radios[target]).toHaveAttribute('aria-checked', 'true');
}

/** Opens the Notebook by keyboard if it is closed, then selects the Clues tab with Home. */
async function openClues(user: User): Promise<void> {
  if (screen.queryByRole('tablist', { name: copy.room.notebook }) === null) {
    await tabTo(user, copy.room.notebook);
    await user.keyboard('{Enter}');
  }
  act(() => screen.getByRole('tab', { selected: true }).focus());
  await user.keyboard('{Home}');
  expect(document.activeElement).toHaveAccessibleName(copy.notebook.cluesTab(2));
}

/** Files a cause on the Accuse page, by keyboard. */
async function fileCause(user: User, label: string): Promise<void> {
  await openAccuseTab(user);
  await chooseCause(user, label);
  await tabTo(user, copy.accuse.button);
  await user.keyboard('{Enter}');
}

/** Pins the three proof readings by keyboard: 370, 371 (The Belt) and 380 (the alarm log). */
async function pinProofSlots(user: User): Promise<void> {
  await tabTo(user, copy.scrub.label);
  await press(user, '{PageUp}', 1);
  await press(user, '{ArrowRight}', 10);
  expect(cursor()).toBe(370);
  await openWitness(user, 'belt');
  await tabTo(user, 'Pin EV-SPD-015610');
  await user.keyboard(' ');

  await tabTo(user, copy.scrub.label);
  await user.keyboard('{ArrowRight}');
  expect(cursor()).toBe(371);
  await tabTo(user, 'Pin EV-SPD-015611');
  await user.keyboard(' ');

  await tabTo(user, copy.scrub.label);
  await press(user, '{ArrowRight}', 9);
  expect(cursor()).toBe(380);
  await openClues(user);
  await tabTo(user, 'Pin EV-STS-015620-B1');
  await user.keyboard(' ');

  // The three Proof_Slots are full: each slot heading shows, and no empty prompt.
  const board = section(copy.h.board);
  copy.proof.slot.forEach((name, i) => {
    expect(within(board).getByRole('heading', { name })).toBeInTheDocument();
    expect(within(board).queryByText(copy.proof.empty[i] ?? '')).toBeNull();
  });
}

/** Closes the closing note with its button, then reads the verdict. */
async function closeGuide(user: User): Promise<void> {
  expect(within(note()).getByText(copy.foreman.counter(4))).toBeDefined();
  const close = await tabTo(user, copy.foreman.close);
  expect(close).toHaveClass('gs-primary');
  await user.keyboard('{Enter}');
  expect(
    screen.queryByRole('complementary', { name: copy.foreman.region }),
  ).toBeNull();
}

describe('Case 1, the guided first case by keyboard, with the Backdrop (13.5)', () => {
  it('completes Leads 1 to 4 in order and closes on a supported verdict, offline', async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error('fetch must not be called with Seance offline on');
    });
    const { user } = renderApp({
      preferences: memoryPreferences(true),
      onboarding: memoryOnboarding(),
      fetch: fetchSpy as unknown as typeof fetch,
      ticker: fakeTicker(),
    });

    // Cold open, dismissed with Enter. Lead 1 starts, with focus on "Skip guide".
    await user.keyboard('{Enter}');
    await screen.findByRole('slider', { name: copy.scrub.label });
    expect(document.activeElement).toHaveAccessibleName(copy.foreman.skip);
    expect(document.querySelector('.gs-scene')).toBeNull();
    expect(document.querySelector('.gs-hotspots')).not.toBeNull();
    expectLead(1);

    // Lead 1: file the motor-heat cause. Lead 2 starts.
    await fileCause(user, copy.hyp['H1-motor-thermal']);
    expectLead(2);

    // Lead 2: scrub before the first alarm. Lead 3 starts.
    await tabTo(user, copy.scrub.label);
    await press(user, '{PageDown}', 6);
    expect(cursor()).toBe(300);
    expectLead(3);

    // Lead 3: pin the three proof readings. Lead 4 starts.
    await pinProofSlots(user);
    expectLead(4);

    // Lead 4: file the jam cause and close the guide.
    await fileCause(user, copy.hyp['H3-jam']);
    expect(
      within(section(copy.h.verdict)).getByText(copy.verdict.word.supported),
    ).toBeDefined();
    await closeGuide(user);

    expect(fetchSpy).not.toHaveBeenCalled();
  }, 120_000);

  it('skips Lead 2 when it is already done, and completes the rest, offline', async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error('fetch must not be called with Seance offline on');
    });
    const { user } = renderApp({
      preferences: memoryPreferences(true),
      onboarding: memoryOnboarding(),
      fetch: fetchSpy as unknown as typeof fetch,
      ticker: fakeTicker(),
    });

    await user.keyboard('{Enter}');
    await screen.findByRole('slider', { name: copy.scrub.label });
    expectLead(1);

    // Scrubbing before the first alarm completes Lead 2 while Lead 1 is still open.
    await tabTo(user, copy.scrub.label);
    await press(user, '{PageDown}', 6);
    expect(cursor()).toBe(300);
    expectLead(1);

    // Lead 1 done: the guide goes past Lead 2 to Lead 3.
    await fileCause(user, copy.hyp['H1-motor-thermal']);
    expectLead(3);

    await pinProofSlots(user);
    expectLead(4);

    await fileCause(user, copy.hyp['H3-jam']);
    expect(
      within(section(copy.h.verdict)).getByText(copy.verdict.word.supported),
    ).toBeDefined();
    await closeGuide(user);

    expect(fetchSpy).not.toHaveBeenCalled();
  }, 120_000);
});
