import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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

  it('puts Term_Buttons for PLC and "latched and not acknowledged" beside the alarm log', () => {
    setup(readyState(data, { cursor: 660 }));
    const log = panelOf(copy.h.alarmLog);
    expect(
      within(log).getByRole('button', {
        name: copy.glossary.termButton('PLC'),
      }),
    ).toBeDefined();
    expect(
      within(log).getByRole('button', {
        name: copy.glossary.termButton('latched and not acknowledged'),
      }),
    ).toBeDefined();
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
