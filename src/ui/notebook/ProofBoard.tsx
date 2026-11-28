import type { KeyboardEvent } from 'react';
import { WITNESS_NAMES, wallClock } from '../../engine';
import { EvidenceLink } from '../components/EvidenceLink';
import { copy } from '../copy';
import { useCaseData } from '../state/context';
import type { ProofBoard as Board } from './proof-slots';

interface ProofBoardProps {
  board: Board;
  /** Shows an Unpin button on each entry, and the Delete and Backspace keys. */
  editable?: boolean;
  onUnpin?: (id: string) => void;
  /** Receives each entry's element, so the owner can move focus after an unpin. */
  itemRef?: (id: string, el: HTMLLIElement | null) => void;
}

/**
 * The three Proof_Slots and the Supporting_List (gameplay-clarity 7.1, 7.5, 7.6).
 * Presentational: it classifies nothing and decides nothing; the board comes
 * from `buildProofBoard`. Read-only unless `editable` is set.
 */
export function ProofBoard({
  board,
  editable = false,
  onUnpin,
  itemRef,
}: ProofBoardProps): React.JSX.Element {
  const { ledger } = useCaseData();

  function renderEntry(id: string): React.JSX.Element | null {
    const entry = ledger.byId(id);
    if (entry === undefined) return null;

    function onKeyDown(event: KeyboardEvent<HTMLLIElement>): void {
      if (event.target !== event.currentTarget) return;
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      event.preventDefault();
      onUnpin?.(id);
    }

    return (
      <li
        key={id}
        className="gs-board-item"
        tabIndex={editable ? 0 : undefined}
        ref={(el) => itemRef?.(id, el)}
        onKeyDown={editable ? onKeyDown : undefined}
      >
        <span>{WITNESS_NAMES[entry.witness]}</span>{' '}
        <span className="gs-mono">{wallClock(entry.t)}</span>{' '}
        <span>{entry.summary}</span> <EvidenceLink id={id} />{' '}
        {editable ? (
          <button
            type="button"
            className="gs-pin"
            aria-pressed="true"
            aria-label={copy.proof.unpinName(id)}
            onClick={() => onUnpin?.(id)}
          >
            {copy.unpin}
          </button>
        ) : null}
      </li>
    );
  }

  return (
    <div className="gs-proof-board">
      {board.slots.map((id, slot) => (
        <div key={copy.proof.slot[slot]} className="gs-proof-slot">
          <h4>{copy.proof.slot[slot]}</h4>
          {id === null ? (
            <p className="gs-muted">{copy.proof.empty[slot]}</p>
          ) : (
            <ul className="gs-board">{renderEntry(id)}</ul>
          )}
        </div>
      ))}
      {board.needsStrainSignalTip ? (
        <p className="gs-proof-tip">{copy.proof.strainTip}</p>
      ) : null}
      <div className="gs-proof-supporting">
        <h4>{copy.proof.supporting}</h4>
        {board.supporting.length === 0 ? (
          <p className="gs-muted">{copy.proof.supportingEmpty}</p>
        ) : (
          <ul className="gs-board">
            {board.supporting.map((id) => renderEntry(id))}
          </ul>
        )}
      </div>
    </div>
  );
}
