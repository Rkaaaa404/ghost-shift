import { WITNESS_NAMES, wallClock } from '../../engine';
import { copy } from '../copy';
import { useCaseData, useDispatch } from '../state/context';
import { EvidenceLink } from './EvidenceLink';
import { PinControl } from './PinControl';

/**
 * A cited entry in an answer (11.4): a plain label "{witness name}, {time}"
 * that opens the Evidence_Detail, then the evidence ID, then a Pin_Control.
 * Render it only for an entry with t <= Cursor. An unknown ID shows the ID
 * alone, with no label.
 */
export function EvidenceChip({ id }: { id: string }): React.JSX.Element {
  const { ledger } = useCaseData();
  const dispatch = useDispatch();
  const entry = ledger.byId(id);
  return (
    <span className="gs-chip">
      {entry === undefined ? null : (
        <button
          type="button"
          className="gs-link gs-chip-label"
          onClick={() => dispatch({ type: 'detailOpened', id })}
        >
          {copy.conversation.chip(
            WITNESS_NAMES[entry.witness],
            wallClock(entry.t),
          )}
        </button>
      )}{' '}
      <EvidenceLink id={id} /> <PinControl id={id} />
    </span>
  );
}
