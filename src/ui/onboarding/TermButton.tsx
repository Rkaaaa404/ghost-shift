import { useState } from 'react';
import { Popover } from '../a11y/Popover';
import { copy } from '../copy';
import { glossaryEntry } from './glossary';

/**
 * A "?" beside a technical word (17.5). Click or keyboard opens a popover with
 * that one glossary entry; nothing opens on hover alone. At least 24 × 24 CSS
 * px (22.7). A term the glossary does not hold renders nothing.
 */
export function TermButton({
  term,
}: {
  term: string;
}): React.JSX.Element | null {
  const [open, setOpen] = useState(false);
  const entry = glossaryEntry(term);
  if (entry === undefined) return null;
  return (
    <span className="gs-term">
      <button
        type="button"
        className="gs-term-button"
        aria-label={copy.glossary.termButton(entry.term)}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span aria-hidden="true">{copy.glossary.termMark}</span>
      </button>
      {open ? (
        <Popover title={entry.term} onClose={() => setOpen(false)}>
          <p>{entry.explanation}</p>
          <button type="button" onClick={() => setOpen(false)}>
            {copy.glossary.close}
          </button>
        </Popover>
      ) : null}
    </span>
  );
}
