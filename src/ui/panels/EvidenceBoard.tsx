import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { wallClock } from '../../engine';
import { Dialog } from '../a11y/Dialog';
import { copy } from '../copy';
import { buildProofBoard } from '../notebook/proof-slots';
import { ProofBoard } from '../notebook/ProofBoard';
import { useCaseData, useDispatch, usePinState } from '../state/context';

interface EvidenceBoardProps {
  /** Visible_Pins, sorted by time then ID. */
  pins: readonly string[];
  /** Number of pins later than the cursor. Their IDs never reach this component. */
  hiddenCount: number;
  cursor: number;
  /** The board's panel heading (`tabIndex -1`), the focus target when no pin remains. */
  headingRef: RefObject<HTMLHeadingElement | null>;
}

/**
 * The pinned evidence at the cursor as the Proof_Board (13.3 to 13.8,
 * gameplay-clarity 7.1). A pin later than the cursor is represented only by a
 * count in the notice: no ID, time or summary.
 */
export const EvidenceBoard = memo(function EvidenceBoard({
  pins,
  hiddenCount,
  cursor,
  headingRef,
}: EvidenceBoardProps): React.JSX.Element {
  const { index } = useCaseData();
  const dispatch = useDispatch();
  const { full } = usePinState();
  const board = useMemo(() => buildProofBoard(pins, index), [pins, index]);
  const items = useRef(new Map<string, HTMLLIElement>());
  /** Where focus goes once the unpinned item has left the board. */
  const focusNext = useRef<{ id: string | null } | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  /** After Clear all pins the dialog's opener is gone, so focus goes to the heading. */
  const focusHeading = useRef(false);

  useLayoutEffect(() => {
    const pending = focusNext.current;
    if (pending === null) return;
    focusNext.current = null;
    const target =
      pending.id === null ? undefined : items.current.get(pending.id);
    (target ?? headingRef.current)?.focus();
  }, [pins, headingRef]);

  // Runs after the dialog has unmounted and returned focus to a button that may be gone.
  useLayoutEffect(() => {
    if (!focusHeading.current || confirmingClear) return;
    focusHeading.current = false;
    headingRef.current?.focus();
  }, [confirmingClear, headingRef]);

  /** The board read top to bottom: the three slots, then the Supporting_List. */
  const order = [
    ...board.slots.filter((id): id is string => id !== null),
    ...board.supporting,
  ];

  function unpin(id: string): void {
    const at = order.indexOf(id);
    focusNext.current = { id: order[at + 1] ?? order[at - 1] ?? null };
    dispatch({ type: 'unpin', id });
  }

  const total = pins.length + hiddenCount;
  return (
    <div>
      {total > 0 ? (
        <button type="button" onClick={() => setConfirmingClear(true)}>
          {copy.clearPins}
        </button>
      ) : null}
      {confirmingClear ? (
        <Dialog
          title={copy.clearPins}
          onClose={() => setConfirmingClear(false)}
        >
          <p>{copy.clearPinsConfirm}</p>
          <div className="gs-dialog-actions">
            <button
              type="button"
              onClick={() => {
                focusHeading.current = true;
                setConfirmingClear(false);
                dispatch({ type: 'pinsCleared' });
              }}
            >
              {copy.clearPinsConfirmButton}
            </button>
            <button type="button" onClick={() => setConfirmingClear(false)}>
              {copy.cancel}
            </button>
          </div>
        </Dialog>
      ) : null}
      {hiddenCount > 0 ? (
        <p className="gs-hidden-pins">
          {copy.hiddenPins(hiddenCount, wallClock(cursor))}
        </p>
      ) : null}
      {full ? <p className="gs-board-full">{copy.board.full}</p> : null}
      <ProofBoard
        board={board}
        editable
        onUnpin={unpin}
        itemRef={(id, el) => {
          if (el === null) items.current.delete(id);
          else items.current.set(id, el);
        }}
      />
    </div>
  );
});
