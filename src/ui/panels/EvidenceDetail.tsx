import { WITNESS_NAMES, wallClock } from '../../engine';
import { Dialog } from '../a11y/Dialog';
import { PinControl } from '../components/PinControl';
import { copy } from '../copy';
import { useCaseData, useDispatch } from '../state/context';

/**
 * The detail dialog for one visible entry (10.1 to 10.3). It renders nothing
 * for an unknown ID or an entry later than the cursor.
 */
export function EvidenceDetail({
  id,
  cursor,
}: {
  id: string;
  cursor: number;
}): React.JSX.Element | null {
  const { ledger, index } = useCaseData();
  const dispatch = useDispatch();
  const entry = ledger.byId(id);
  if (entry === undefined || !index.isVisible(id, cursor)) return null;
  const L = copy.detail.label;
  return (
    <Dialog
      title={copy.detailTitle(entry.id)}
      onClose={() => dispatch({ type: 'detailClosed' })}
    >
      <dl className="gs-detail">
        <dt>{L.id}</dt>
        <dd className="gs-mono">{entry.id}</dd>
        <dt>{L.time}</dt>
        <dd className="gs-mono">{wallClock(entry.t)}</dd>
        <dt>{L.witness}</dt>
        <dd>{WITNESS_NAMES[entry.witness]}</dd>
        {entry.register === null ? null : (
          <>
            <dt>{L.register}</dt>
            <dd className="gs-mono">{entry.register}</dd>
            <dt>{L.raw}</dt>
            <dd className="gs-mono">{entry.raw}</dd>
          </>
        )}
        <dt>{L.summary}</dt>
        <dd>{entry.summary}</dd>
      </dl>
      <div className="gs-dialog-actions">
        <PinControl id={entry.id} />
        <button
          type="button"
          onClick={() => dispatch({ type: 'detailClosed' })}
        >
          {copy.close}
        </button>
      </div>
    </Dialog>
  );
}
