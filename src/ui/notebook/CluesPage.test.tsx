import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { EvidenceId } from '../../sim';
import { copy } from '../copy';
import { hiddenPinCount, visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';
import {
  applyActions,
  caseDataFor,
  readyState,
} from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import { CluesPage } from './CluesPage';

const data = caseDataFor();

function setup(state: UiState) {
  return renderWithReducer(
    (s) => (
      <>
        <CluesPage
          cursor={s.cursor}
          index={data.index}
          pins={visiblePins(s, data.index)}
          hiddenCount={hiddenPinCount(s, data.index)}
        />
        <output data-testid="pins">{s.pinSet.join(',')}</output>
      </>
    ),
    { state, data },
  );
}

const panelOf = (heading: string): HTMLElement =>
  screen
    .getByRole('heading', { name: heading, level: 3 })
    .closest('section') as HTMLElement;

describe('CluesPage (12.1 to 12.5)', () => {
  it('shows Pinned clues, Alarm log and Shift notes in that order, as h3 panels', () => {
    setup(readyState(data, { cursor: 660 }));
    const headings = screen
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(headings).toEqual(['Pinned clues', copy.h.alarmLog, copy.h.notes]);
  });

  it('puts one Term_Button, for "latched and not acknowledged", beside the alarm log', () => {
    setup(readyState(data, { cursor: 660 }));
    const log = panelOf(copy.h.alarmLog);
    expect(
      within(log).getByRole('button', {
        name: copy.glossary.termButton('latched and not acknowledged'),
      }),
    ).toBeDefined();
    expect(
      within(log).queryByRole('button', {
        name: copy.glossary.termButton('PLC'),
      }),
    ).toBeNull();
  });

  it('shows the alarm log as printouts and no events list', () => {
    const { container } = setup(readyState(data, { cursor: 660 }));
    const log = panelOf(copy.h.alarmLog);
    expect(log.querySelector('table')).toBeNull();
    const slips = log.querySelectorAll('.gs-printout');
    expect(slips.length).toBe(data.index.logRowsUpTo(660).length);
    expect(container.querySelector('.gs-printouts .gs-note')).not.toBeNull();
    expect(container.querySelector('.gs-events')).toBeNull();
  });

  it('pins from an alarm printout and from a note printout', async () => {
    const { user } = setup(readyState(data, { cursor: 660 }));
    const log = panelOf(copy.h.alarmLog);
    await user.click(within(log).getByRole('button', { name: 'Pin EV-ALM-1' }));
    const notes = panelOf(copy.h.notes);
    await user.click(
      within(notes).getByRole('button', { name: 'Pin EV-NOTE-2' }),
    );
    expect(screen.getByTestId('pins').textContent).toBe('EV-ALM-1,EV-NOTE-2');
    const board = panelOf('Pinned clues');
    expect(within(board).getAllByRole('listitem')).toHaveLength(2);
  });

  it('quotes notes verbatim with their authors', () => {
    setup(readyState(data, { cursor: 660 }));
    const notes = panelOf(copy.h.notes);
    for (const note of data.index.notesUpTo(660)) {
      expect(notes.textContent).toContain(note.text);
    }
    expect(notes.textContent).toContain('The Day Shift');
    expect(notes.textContent).toContain('The Night Watch');
  });

  it('shows the hidden-pin notice after scrubbing back, without the hidden ID', () => {
    const state = applyActions(
      readyState(data, { cursor: 380 }),
      { type: 'pin', id: 'EV-ALM-1' },
      { type: 'cursorSet', t: 370 },
    );
    setup(state);
    const board = panelOf('Pinned clues');
    expect(
      within(board).getByText(copy.hiddenPins(1, '01:56:10')),
    ).toBeDefined();
    expect(within(board).queryAllByRole('listitem')).toHaveLength(0);
    for (const heading of ['Pinned clues', copy.h.alarmLog, copy.h.notes]) {
      expect(panelOf(heading).textContent).not.toContain('EV-ALM-1');
    }
  });
});

/** Pins as the state holds them (branded IDs). */
const asIds = (xs: readonly string[]): EvidenceId[] => xs as EvidenceId[];

/** The three example pins of gameplay-clarity 6.9 (default seed). */
const EXAMPLE = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'];

/** One Proof_Slot, by its label. */
const slotOf = (label: string): HTMLElement =>
  screen
    .getByRole('heading', { name: label, level: 4 })
    .closest('.gs-proof-slot') as HTMLElement;

describe('the Proof_Board on the Clues page (gameplay-clarity 7.1, 7.5 to 7.7)', () => {
  it('fills all three slots with the example pins at 380, and shows no prompt', () => {
    setup(readyState(data, { cursor: 380, pinSet: asIds(EXAMPLE) }));
    const [normal, change, strain] = copy.proof.slot.map((label) =>
      slotOf(label),
    ) as [HTMLElement, HTMLElement, HTMLElement];
    expect(normal.textContent).toContain('EV-SPD-015610');
    expect(change.textContent).toContain('EV-SPD-015611');
    expect(strain.textContent).toContain('EV-STS-015620-B1');
    for (const prompt of copy.proof.empty) {
      expect(screen.queryByText(prompt)).toBeNull();
    }
    expect(
      within(panelOf('Pinned clues')).getByText(copy.proof.supportingEmpty),
    ).toBeDefined();
  });

  it('shows the prompt of the one empty slot when two example pins are visible at 371', () => {
    setup(readyState(data, { cursor: 371, pinSet: asIds(EXAMPLE) }));
    expect(slotOf(copy.proof.slot[0] ?? '').textContent).toContain(
      'EV-SPD-015610',
    );
    expect(slotOf(copy.proof.slot[1] ?? '').textContent).toContain(
      'EV-SPD-015611',
    );
    expect(slotOf(copy.proof.slot[2] ?? '').textContent).toContain(
      copy.proof.empty[2],
    );
  });

  it('shows the three prompts with no pins', () => {
    setup(readyState(data, { cursor: 660 }));
    copy.proof.slot.forEach((label, i) => {
      expect(slotOf(label).textContent).toContain(copy.proof.empty[i]);
    });
    expect(
      within(panelOf('Pinned clues')).queryAllByRole('listitem'),
    ).toHaveLength(0);
  });

  it('shows the Strain_Tip when only an alarm is pinned', () => {
    setup(readyState(data, { cursor: 380, pinSet: asIds(['EV-ALM-1']) }));
    expect(screen.getByText(copy.proof.strainTip)).toBeDefined();
    expect(slotOf(copy.proof.slot[2] ?? '').textContent).toContain(
      copy.proof.empty[2],
    );
  });

  it('shows a pin later than the Cursor nowhere in the board', () => {
    setup(
      readyState(data, { cursor: 370, pinSet: asIds(['EV-STS-015620-B1']) }),
    );
    const board = panelOf('Pinned clues');
    expect(board.textContent).not.toContain('EV-STS-015620-B1');
    expect(board.textContent).toContain(copy.hiddenPins(1, '01:56:10'));
    copy.proof.slot.forEach((label, i) => {
      expect(slotOf(label).textContent).toContain(copy.proof.empty[i]);
    });
  });
});
