import { memo } from 'react';
import { WITNESS_NAMES, wallClock } from '../../engine';
import { PinControl } from '../components/PinControl';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';

/**
 * Shift notes up to the cursor, quoted verbatim (8.1 to 8.3). A note written
 * before the window is always shown and labelled "before this shift".
 */
export const NotesPanel = memo(function NotesPanel({
  cursor,
  index,
}: {
  cursor: number;
  index: LedgerIndex;
}): React.JSX.Element {
  const notes = index.notesUpTo(cursor);
  if (notes.length === 0) return <p className="gs-muted">{copy.notes.empty}</p>;
  return (
    <div className="gs-notes">
      {notes.map((note) => (
        <blockquote key={note.id} className="gs-note">
          <p className="gs-note-text">{note.text}</p>
          <footer className="gs-note-meta">
            <span>{WITNESS_NAMES[note.witness]}</span>{' '}
            <span className="gs-mono">{note.id}</span>{' '}
            <span className="gs-mono">{wallClock(note.t)}</span>
            {note.t < 0 ? <span> ({copy.notes.beforeShift})</span> : null}{' '}
            <PinControl id={note.id} />
          </footer>
        </blockquote>
      ))}
    </div>
  );
});
