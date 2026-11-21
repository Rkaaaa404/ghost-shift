import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { wallClock } from '../engine';
import { copy } from './copy';
import { section } from './test-support/layer';
import { memoryPreferences, renderApp } from './test-support/render';

type User = ReturnType<typeof renderApp>['user'];

const MAX_TABS = 300;

function hasName(el: Element | null, name: string): boolean {
  if (el === null) return false;
  try {
    expect(el).toHaveAccessibleName(name);
    return true;
  } catch {
    return false;
  }
}

/** Presses Tab until the focused element has this accessible name. */
async function tabTo(user: User, name: string): Promise<HTMLElement> {
  for (let presses = 0; presses < MAX_TABS; presses += 1) {
    await user.tab();
    if (hasName(document.activeElement, name)) {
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

describe('Case 1, solved with the keyboard alone (22.3, 22.4)', () => {
  it('turns a contradicted first guess into a supported accusation with no mouse, no scene and no network', async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error('fetch must not be called with Séance offline on');
    });
    const { user } = renderApp({
      preferences: memoryPreferences(true),
      fetch: fetchSpy as unknown as typeof fetch,
    });

    // Cold open, dismissed with Enter.
    await user.keyboard('{Enter}');
    await screen.findByRole('slider', { name: copy.scrub.label });
    expect(document.activeElement).toBe(slider());
    expect(document.querySelector('.gs-scene')).toBeNull();

    // The first alarm is the loud one: blame the motor, with no evidence.
    await tabTo(user, copy.hyp['H1-motor-thermal']);
    await user.keyboard('{Enter}');
    await tabTo(user, copy.accuse.button);
    await user.keyboard('{Enter}');
    const verdict = (): HTMLElement => section(copy.h.verdict);
    expect(
      await within(verdict()).findByText(copy.verdict.word.contradicted),
    ).toBeDefined();

    // Back to 01:56:10 (370): Page Down x5 and Right x10 from 02:01:00.
    await tabTo(user, copy.scrub.label);
    await press(user, '{PageDown}', 5);
    await press(user, '{ArrowRight}', 10);
    expect(slider().getAttribute('aria-valuenow')).toBe('370');
    const spd370 = await tabTo(user, 'Pin EV-SPD-015610');
    await user.keyboard(' ');
    expect(spd370).toHaveAccessibleName('Unpin EV-SPD-015610');

    // One second later the belt is below normal.
    await tabTo(user, copy.scrub.label);
    await user.keyboard('{ArrowRight}');
    expect(slider().getAttribute('aria-valuenow')).toBe('371');
    await tabTo(user, 'Pin EV-SPD-015611');
    await user.keyboard(' ');

    // At 380 the torque warning latches: pin it in the Alarm_Log.
    await tabTo(user, copy.scrub.label);
    await press(user, '{ArrowRight}', 9);
    expect(slider().getAttribute('aria-valuenow')).toBe('380');
    const statusPin = await tabTo(user, 'Pin EV-STS-015620-B1');
    expect(section(copy.h.alarmLog).contains(statusPin)).toBe(true);
    await user.keyboard(' ');

    // Ask The Belt what it sees now.
    await tabTo(user, 'The Drive');
    await press(user, '{ArrowRight}', 2);
    expect(screen.getByRole('radio', { name: 'The Belt' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await tabTo(user, copy.intent.observe);
    await user.keyboard('{Enter}');
    expect(
      await within(section(copy.h.testimony)).findByText(
        copy.testimonyLabel('The Belt', wallClock(380)),
      ),
    ).toBeDefined();

    // Accuse the jam with the three pins.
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
