import { useRef } from 'react';
import { Panel } from '../components/Panel';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { TermButton } from '../onboarding/TermButton';
import { AlarmLog } from '../panels/AlarmLog';
import { EvidenceBoard } from '../panels/EvidenceBoard';
import { EventList } from '../panels/EventList';
import { NotesPanel } from '../panels/NotesPanel';

/** Glossary terms beside the alarm log heading (17.6). */
const ALARM_TERMS: readonly string[] = ['PLC', 'latched and not acknowledged'];

/**
 * The Clues page (12.1 to 12.5): the pinned clues, the alarm log as paper
 * printouts followed by the events so far, and the shift notes, verbatim.
 */
export function CluesPage({
  cursor,
  index,
  pins,
  hiddenCount,
}: {
  cursor: number;
  index: LedgerIndex;
  /** Visible_Pins, sorted by time then ID. */
  pins: readonly string[];
  hiddenCount: number;
}): React.JSX.Element {
  const boardHeading = useRef<HTMLHeadingElement>(null);
  return (
    <>
      <Panel heading={copy.h.board} headingRef={boardHeading} level={3}>
        <EvidenceBoard
          pins={pins}
          hiddenCount={hiddenCount}
          cursor={cursor}
          headingRef={boardHeading}
        />
      </Panel>
      <Panel
        heading={copy.h.alarmLog}
        headingExtra={
          <span className="gs-terms">
            {ALARM_TERMS.map((term) => (
              <TermButton key={term} term={term} />
            ))}
          </span>
        }
        level={3}
      >
        <AlarmLog cursor={cursor} index={index} variant="printout" />
        <EventList events={index.eventsUpTo(cursor)} />
      </Panel>
      <Panel heading={copy.h.notes} level={3}>
        <div className="gs-printouts">
          <NotesPanel cursor={cursor} index={index} />
        </div>
      </Panel>
    </>
  );
}
