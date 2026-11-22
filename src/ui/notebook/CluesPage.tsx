import { useRef } from 'react';
import { Panel } from '../components/Panel';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { AlarmLog } from '../panels/AlarmLog';
import { EvidenceBoard } from '../panels/EvidenceBoard';
import { EventList } from '../panels/EventList';
import { NotesPanel } from '../panels/NotesPanel';

/** The Clues page: pinned clues, the alarm log, the events so far and the shift notes. */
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
      <Panel heading={copy.h.alarmLog} level={3}>
        <AlarmLog cursor={cursor} index={index} />
        <EventList events={index.eventsUpTo(cursor)} />
      </Panel>
      <Panel heading={copy.h.notes} level={3}>
        <NotesPanel cursor={cursor} index={index} />
      </Panel>
    </>
  );
}
