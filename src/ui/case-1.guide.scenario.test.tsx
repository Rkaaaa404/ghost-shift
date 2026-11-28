import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { wallClock } from '../engine';
import { copy } from './copy';
import {
  memoryOnboarding,
  memoryPreferences,
  renderApp,
} from './test-support/render';
import { openWitness, section, sheet } from './test-support/room';
import { fakeTicker } from './test-support/ticker';

type User = ReturnType<typeof renderApp>['user'];

const MAX_TABS = 300;

beforeEach(() => {
  // The shed falls back to the 2D Backdrop: no WebGL (22.1).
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

function hasName(
  el: Element | null,
  name: string | RegExp,
  role?: string,
): boolean {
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
  name: string | RegExp,
  role?: string,
): Promise<HTMLElement> {
  for (let presses = 0; presses < MAX_TABS; presses += 1) {
    await user.tab();
    if (hasName(document.activeElement, name, role)) {
      return document.activeElement as HTMLElement;
    }
  }
  throw new Error(`No element named "${String(name)}" within ${MAX_TABS} Tabs`);
}

async function press(user: User, key: string, times: number): Promise<void> {
  for (let i = 0; i < times; i += 1) await user.keyboard(key);
}

const slider = (): HTMLElement =>
  screen.getByRole('slider', { name: copy.scrub.label });
const cursor = (): number => Number(slider().getAttribute('aria-valuenow'));
const note = (): HTMLElement =>
  screen.getByRole('complementary', { name: copy.foreman.region });
const expectStep = (n: number): void => {
  expect(within(note()).getByText(copy.foreman.counter(n))).toBeDefined();
};
const idTime = (t: number): string => wallClock(t).replaceAll(':', '');

describe('Case 1, the guided first case with the keyboard alone (4.9, 21.3, 22.1, 27.4)', () => {
  it('walks the seven steps, waits for each real action, and closes on a supported verdict with no network', async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error('fetch must not be called with Seance offline on');
    });
    const { user, deps } = renderApp({
      preferences: memoryPreferences(true),
      onboarding: memoryOnboarding(),
      fetch: fetchSpy as unknown as typeof fetch,
      ticker: fakeTicker(),
    });

    // Cold open, dismissed with Enter. The guide starts at step 1 with focus on "Got it".
    await user.keyboard('{Enter}');
    await screen.findByRole('slider', { name: copy.scrub.label });
    expect(document.activeElement).toHaveAccessibleName(copy.foreman.gotIt);
    expect(document.querySelector('.gs-scene')).toBeNull();
    expect(document.querySelector('.gs-hotspots')).not.toBeNull();
    expectStep(1);

    // (1) Got it.
    await user.keyboard('{Enter}');
    expectStep(2);

    // (2) Home on the Track, speed 16x, then Play. Playing completes step 2; the guide never waits on a timer.
    await tabTo(user, copy.scrub.label);
    await user.keyboard('{Home}');
    expect(cursor()).toBe(0);
    expectStep(2);
    await user.tab({ shift: true });
    expect(document.activeElement).toHaveAccessibleName(/^Playback speed/);
    await user.keyboard('{Enter}{Enter}');
    expect(
      screen.getByRole('button', { name: /^Playback speed/ }),
    ).toHaveTextContent(/^16x$/);
    expectStep(2);
    // Shift+Tab from the Speed_Button passes +1 s (gameplay-clarity 5.1 order) before Play.
    await user.tab({ shift: true });
    expect(document.activeElement).toHaveAccessibleName(copy.deck.forwardName);
    await user.tab({ shift: true });
    expect(document.activeElement).toHaveAccessibleName(copy.deck.play);
    await user.keyboard('{Enter}');
    expectStep(3);

    // (3) A few seconds of tape at 16x, then Pause. The tape alone does not complete step 3.
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(cursor()).toBeGreaterThan(0);
    expect(cursor()).toBeLessThan(380);
    await tabTo(user, new RegExp(copy.deck.pause));
    await user.keyboard('{Enter}');
    const paused = cursor();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(cursor()).toBe(paused);
    expectStep(3);
    // No alarm is visible at this Cursor, so the note gives the variant without "the last alarm".
    expect(within(note()).getByText(copy.foreman.step3NoAlarm)).toBeDefined();

    // Move the Cursor back before the first alarm: Home on the Track. Step 3 began before the alarm, so this move completes it.
    await tabTo(user, copy.scrub.label);
    await user.keyboard('{Home}');
    expect(cursor()).toBe(0);
    expectStep(4);

    // (4) Ask The Belt from its Hotspot and read the reply. The reply completes step 4.
    await tabTo(user, copy.room.hotspotName('The Drive', copy.backdrop.drive));
    await press(user, '{ArrowRight}', 2);
    expect(document.activeElement).toHaveAccessibleName(
      copy.room.hotspotName('The Belt', copy.backdrop.belt),
    );
    await user.keyboard('{Enter}');
    // The Witness_Sheet of The Belt holds the reply (3.1).
    const log = (): HTMLElement =>
      sheet('belt').querySelector<HTMLElement>(
        '.gs-conversation',
      ) as HTMLElement;
    expect(
      await within(log()).findByText(copy.conversation.askedAt(wallClock(0))),
    ).toBeDefined();
    expect(log().querySelectorAll('.gs-claims li').length).toBeGreaterThan(0);
    expectStep(5);

    // (5) Go to 370 (01:56:10) on the Track: Home, Page Up x6, Shift+Right. Pin The Belt's reading from its Witness_Sheet.
    await tabTo(user, copy.scrub.label);
    await user.keyboard('{Home}');
    await press(user, '{PageUp}', 6);
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(cursor()).toBe(370);
    expectStep(5);
    await openWitness(user, 'belt');
    const first = await tabTo(user, `Pin EV-SPD-${idTime(370)}`);
    await user.keyboard(' ');
    expect(first).toHaveAccessibleName(`Unpin EV-SPD-${idTime(370)}`);
    expectStep(6);

    // The second reading of 27.3, pinned from the same sheet before the Notebook opens (it closes the sheet).
    await tabTo(user, copy.scrub.label);
    await user.keyboard('{ArrowRight}');
    expect(cursor()).toBe(371);
    await tabTo(user, `Pin EV-SPD-${idTime(371)}`);
    await user.keyboard(' ');
    expectStep(6);

    // (6) Open the Notebook. Step 6 completes on the opening.
    await tabTo(user, copy.room.notebook);
    await user.keyboard('{Enter}');
    expect(document.activeElement).toHaveAttribute('role', 'tab');
    expectStep(7);

    // (7) The third pin, the alarm printout at 380, then accuse "Conveyor jammed".
    await tabTo(user, copy.scrub.label);
    await press(user, '{ArrowRight}', 9);
    expect(cursor()).toBe(380);
    await tabTo(user, copy.notebook.cluesTab(2), 'tab');
    await tabTo(user, 'Pin EV-STS-015620-B1');
    await user.keyboard(' ');
    expectStep(7);

    await tabTo(user, copy.notebook.cluesTab(3), 'tab');
    await user.keyboard('{End}');
    expect(document.activeElement).toHaveAccessibleName(copy.notebook.accuse);
    await tabTo(user, copy.hyp['H1-motor-thermal']);
    await press(user, '{ArrowRight}', 2);
    expect(
      screen.getByRole('radio', { name: copy.hyp['H3-jam'] }),
    ).toHaveAttribute('aria-checked', 'true');
    await tabTo(user, copy.accuse.button);
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(
        within(section(copy.h.verdict)).getByText(copy.verdict.word.supported),
      ).toBeDefined(),
    );

    // The closing note for a SUPPORTED verdict; "Close guide" ends it and the progress is stored as done.
    const closing = copy.foreman.closing.supported;
    expect(within(note()).getByText(closing.title)).toBeDefined();
    expect(within(note()).getByText(closing.text)).toBeDefined();
    expect(deps.onboarding?.read()).toEqual({ kind: 'done' });
    await tabTo(user, copy.foreman.close);
    await user.keyboard('{Enter}');
    expect(
      screen.queryByRole('complementary', { name: copy.foreman.region }),
    ).toBeNull();
    expect(deps.onboarding?.read()).toEqual({ kind: 'done' });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(document.querySelector('.gs-scene')).toBeNull();
  }, 120_000);
});
