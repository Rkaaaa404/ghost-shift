import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import {
  accuse,
  openPage,
  openRoom,
  openWitness,
  sheet,
} from '../test-support/room';

/**
 * Requirement 9.3 and D19: each Surface shows at most one Primary_Action, the
 * one `.gs-primary` button. A Surface with none visible has zero.
 */

const primaries = (surface: Element): number =>
  surface.querySelectorAll('.gs-primary').length;

const deck = (): HTMLElement => {
  const play = document.querySelector('.gs-deck-play');
  if (play === null) throw new Error('no Play button');
  return play.closest('section') as HTMLElement;
};

const foremanNote = (): HTMLElement =>
  screen.getByRole('complementary', { name: copy.foreman.region });

describe('one Primary_Action per surface (9.3, D19)', () => {
  it('the deck has exactly one primary action, Play/Pause', async () => {
    await openRoom();
    expect(primaries(deck())).toBe(1);
    expect(deck().querySelector('.gs-primary')?.className).toContain(
      'gs-deck-play',
    );
  });

  it('the Witness_Sheet has exactly one primary action, Ask', async () => {
    const { user } = await openRoom();
    await openWitness(user, 'belt');
    expect(primaries(sheet('belt'))).toBe(1);
    expect(
      within(sheet('belt')).getByRole('button', { name: copy.ask.button })
        .className,
    ).toContain('gs-primary');
  });

  it('the Accuse page has exactly one primary action, Accuse', async () => {
    const { user } = await openRoom();
    await openPage(user, 'accuse');
    expect(primaries(screen.getByRole('tabpanel'))).toBe(1);
  });

  it('the Clues page has no primary action', async () => {
    const { user } = await openRoom();
    await openPage(user, 'clues');
    expect(primaries(screen.getByRole('tabpanel'))).toBe(0);
  });

  it('the Foreman_Note at step 1 has exactly one primary action, "Got it"', async () => {
    await openRoom({ guide: 'run' });
    expect(primaries(foremanNote())).toBe(1);
    expect(
      within(foremanNote()).getByRole('button', { name: copy.foreman.gotIt })
        .className,
    ).toContain('gs-primary');
  });

  it('the closing Foreman_Note has exactly one primary action, "Close guide"', async () => {
    const { user } = await openRoom({ progress: { kind: 'step', step: 7 } });
    await accuse(user, copy.hyp['H1-motor-thermal']);
    await waitFor(() =>
      expect(
        within(foremanNote()).getByRole('button', {
          name: copy.foreman.close,
        }).className,
      ).toContain('gs-primary'),
    );
    expect(primaries(foremanNote())).toBe(1);
  });

  it('no surface has two: the whole room with a sheet open has the deck and Ask only', async () => {
    const { user } = await openRoom();
    await openWitness(user, 'belt');
    expect(document.querySelectorAll('.gs-primary')).toHaveLength(2);
    expect(primaries(deck())).toBe(1);
    expect(primaries(sheet('belt'))).toBe(1);
  });
});
