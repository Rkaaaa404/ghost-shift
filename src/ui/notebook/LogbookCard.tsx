import { memo } from 'react';
import { WITNESS_NAMES } from '../../engine';
import type { Witness } from '../../sim';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { StatusPanel } from '../panels/StatusPanel';

const LOGBOOK: Witness = 'logbook';

/** The Logbook on the Machines page: the status bits in words, and Ask (9.5). */
export const LogbookCard = memo(function LogbookCard({
  cursor,
  index,
  onAsk,
}: {
  cursor: number;
  index: LedgerIndex;
  onAsk: (witness: Witness) => void;
}): React.JSX.Element {
  const name = WITNESS_NAMES[LOGBOOK];
  return (
    <article className="gs-machine-card" aria-label={copy.machines.logbook}>
      <h3 className="gs-machine-title">{copy.machines.logbook}</h3>
      <p className="gs-muted">{name}</p>
      <StatusPanel cursor={cursor} index={index} variant="plain" />
      <div className="gs-readout-row">
        <button type="button" onClick={() => onAsk(LOGBOOK)}>
          {copy.machines.ask(name)}
        </button>
      </div>
    </article>
  );
});
