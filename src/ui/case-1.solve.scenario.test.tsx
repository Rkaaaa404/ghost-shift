import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { wallClock } from '../engine';
import { copy } from './copy';
import {
  memoryOnboarding,
  memoryPreferences,
  renderApp,
} from './test-support/render';
import { openWitness, section, sheet } from './test-support/room';

type User = ReturnType<typeof renderApp>['user'];

const MAX_TABS = 300;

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
  throw new Error(`No element named "${name}" within ${MAX_TABS} Tab presses`);
}

async function press(user: User, key: string, times: number): Promise<void> {
  for (let i = 0; i < times; i += 1) await user.keyboard(key);
}

const slider = (): HTMLElement =>
  screen.getByRole('slider', { name: copy.scrub.label });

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

describe('Case 1, solved with the keyboard alone (13.5)', () => {
  it('files the motor-heat cause, pins the three slots, asks one question, and files the jam cause', async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error('fetch must not be called with Séance offline on');
    });
    const { user } = renderApp({
      preferences: memoryPreferences(true),
      // A fresh store, so the guide starts; the test skips it by keyboard below.
      onboarding: memoryOnboarding(),
      fetch: fetchSpy as unknown as typeof fetch,
    });

    // Cold open, dismissed with Enter. The guide starts and focus is on "Skip guide" (8.9).
    await user.keyboard('{Enter}');
    await screen.findByRole('slider', { name: copy.scrub.label });
    expect(document.activeElement).toHaveAccessibleName(copy.foreman.skip);
    // Skip the guide by keyboard; Play/Pause takes focus.
    await tabTo(user, copy.foreman.skip);
    await user.keyboard('{Enter}');
    expect(
      screen.queryByRole('complementary', { name: copy.foreman.region }),
    ).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: copy.deck.play }),
    );
    expect(document.querySelector('.gs-scene')).toBeNull();

    // Open the Notebook on the Accuse tab, and file the motor-heat cause at 660.
    await tabTo(user, copy.room.notebook);
    await user.keyboard('{Enter}');
    expect(document.activeElement).toHaveAttribute('role', 'tab');
    await user.keyboard('{End}');
    expect(document.activeElement).toHaveAccessibleName(copy.notebook.accuse);
    await tabTo(user, copy.hyp['H1-motor-thermal']);
    await user.keyboard('{Enter}');
    await tabTo(user, copy.accuse.button);
    await user.keyboard('{Enter}');
    const verdict = (): HTMLElement => section(copy.h.verdict);
    expect(
      await within(verdict()).findByText(copy.verdict.word.contradicted),
    ).toBeDefined();
    // The cover story is tagged "Disproved", and the verdict names the next step.
    expect(screen.getByText(copy.accuse.disproved)).toBeInTheDocument();
    expect(
      within(verdict()).getByText(copy.verdictNext.contradicted ?? ''),
    ).toBeInTheDocument();

    // Back to 01:56:10 (370): Page Down x5 and Right x10 from 02:01:00, on the Track.
    await tabTo(user, copy.scrub.label);
    await press(user, '{PageDown}', 5);
    await press(user, '{ArrowRight}', 10);
    expect(slider().getAttribute('aria-valuenow')).toBe('370');

    // The Belt's Witness_Sheet at 370, then pin its reading.
    await openWitness(user, 'belt');
    const spd370 = await tabTo(user, 'Pin EV-SPD-015610');
    await user.keyboard(' ');
    expect(spd370).toHaveAccessibleName('Unpin EV-SPD-015610');

    // One second later the belt is below normal.
    await tabTo(user, copy.scrub.label);
    await user.keyboard('{ArrowRight}');
    expect(slider().getAttribute('aria-valuenow')).toBe('371');
    await tabTo(user, 'Pin EV-SPD-015611');
    await user.keyboard(' ');

    // At 380 the torque warning latches: pin it in the alarm Printouts on the Clues tab.
    await tabTo(user, copy.scrub.label);
    await press(user, '{ArrowRight}', 9);
    expect(slider().getAttribute('aria-valuenow')).toBe('380');
  await openClues(user);
    const statusPin = await tabTo(user, 'Pin EV-STS-015620-B1');
    expect(section(copy.h.alarmLog).contains(statusPin)).toBe(true);
    expect(statusPin.closest('.gs-log-printouts')).not.toBeNull();
    await user.keyboard(' ');

    // The three Proof_Slots are full: each slot shows its heading, and no empty prompt.
    const board = section(copy.h.board);
    copy.proof.slot.forEach((name, i) => {
      expect(within(board).getByRole('heading', { name })).toBeInTheDocument();
      expect(within(board).queryByText(copy.proof.empty[i] ?? '')).toBeNull();
    });

    // Ask The Belt one quick question from its Witness_Sheet, by keyboard.
    await openWitness(user, 'belt');
    await tabTo(user, copy.intent.timeline);
    await user.keyboard('{Enter}');
    const log = (): HTMLElement =>
      sheet('belt').querySelector<HTMLElement>(
        '.gs-conversation',
      ) as HTMLElement;
    expect(
      (
        await within(log()).findAllByText(
          copy.conversation.askedAt(wallClock(380)),
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(
      within(log()).getAllByText(copy.intent.timeline).length,
    ).toBeGreaterThan(0);
    expect(log().querySelectorAll('.gs-claims li').length).toBeGreaterThan(0);

    // File the jam cause from the Accuse tab, with the keyboard.
    if (screen.queryByRole('tablist', { name: copy.room.notebook }) === null) {
      await tabTo(user, copy.room.notebook);
      await user.keyboard('{Enter}');
      await user.keyboard('{End}');
    } else {
      await tabTo(user, copy.notebook.accuse, 'tab');
      await user.keyboard('{Enter}');
    }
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
        within(verdict()).getByText(copy.verdict.word.supported),
      ).toBeDefined(),
    );

    // The coroner's report follows a supported verdict.
    const report = section(copy.h.coroner);
    for (const label of [
      'The belt still runs at normal speed',
      'The belt slows: the jam begins',
      'The drive strains; the torque warning latches and is never acknowledged',
    ]) {
      expect(await within(report).findByText(label)).toBeDefined();
    }

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(document.querySelector('.gs-scene')).toBeNull();
  }, 120_000);
});
