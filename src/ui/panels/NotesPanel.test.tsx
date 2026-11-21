import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { copy } from '../copy';
import { caseDataFor } from '../test-support/arbitraries';
import { renderPanel } from '../test-support/render';
import { NotesPanel } from './NotesPanel';

const data = caseDataFor();

const noteIds = (container: HTMLElement): string[] =>
  [...container.querySelectorAll('blockquote')].map(
    (q) => q.querySelector('.gs-mono')?.textContent ?? '',
  );

describe('NotesPanel (8.1 to 8.4)', () => {
  it('at 339 shows only EV-NOTE-1, labelled 14:00:00 before this shift', () => {
    const { container } = renderPanel(
      <NotesPanel cursor={339} index={data.index} />,
      { data },
    );
    expect(noteIds(container)).toEqual(['EV-NOTE-1']);
    expect(screen.getByText('14:00:00')).toBeDefined();
    expect(screen.getByText(`(${copy.notes.beforeShift})`)).toBeDefined();
    expect(screen.getByText('The Day Shift')).toBeDefined();
  });

  it('adds EV-NOTE-2 at 340 and shows all three at 660', () => {
    const at340 = renderPanel(<NotesPanel cursor={340} index={data.index} />, {
      data,
    });
    expect(noteIds(at340.container)).toEqual(['EV-NOTE-1', 'EV-NOTE-2']);
    at340.unmount();
    const at660 = renderPanel(<NotesPanel cursor={660} index={data.index} />, {
      data,
    });
    expect(noteIds(at660.container)).toEqual([
      'EV-NOTE-1',
      'EV-NOTE-2',
      'EV-NOTE-3',
    ]);
    expect(screen.getAllByText('The Night Watch')).toHaveLength(2);
    // Only the note written before the shift carries the label.
    expect(screen.getAllByText(`(${copy.notes.beforeShift})`)).toHaveLength(1);
  });

  it('quotes the ledger text exactly and offers a Pin control per note', () => {
    renderPanel(<NotesPanel cursor={660} index={data.index} />, { data });
    for (const e of data.ledger.entries) {
      if (e.kind !== 'note') continue;
      expect(screen.getByText(e.text)).toBeDefined();
      expect(screen.getByRole('button', { name: `Pin ${e.id}` })).toBeDefined();
    }
  });
});
