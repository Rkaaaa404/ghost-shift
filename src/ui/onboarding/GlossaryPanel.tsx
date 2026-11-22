import { Fragment, memo } from 'react';
import { Popover } from '../a11y/Popover';
import { copy } from '../copy';
import { GLOSSARY_ENTRIES } from './glossary';

/**
 * The Glossary_Panel (Requirement 17): every entry in one non-modal popover.
 * It takes no Cursor, so it is the same at every time and a Cursor step never
 * re-renders it (17.3, 25.3). Focus moves in on open and back to the opener on
 * close, and Escape closes it, all through `Popover`.
 */
export const GlossaryPanel = memo(function GlossaryPanel({
  onClose,
}: {
  onClose: () => void;
}): React.JSX.Element {
  return (
    <Popover
      title={copy.glossary.heading}
      onClose={onClose}
      className="gs-glossary"
    >
      <dl className="gs-glossary-list">
        {GLOSSARY_ENTRIES.map((entry) => (
          <Fragment key={entry.term}>
            <dt>{entry.term}</dt>
            <dd>{entry.explanation}</dd>
          </Fragment>
        ))}
      </dl>
      <button type="button" onClick={onClose}>
        {copy.glossary.close}
      </button>
    </Popover>
  );
});
