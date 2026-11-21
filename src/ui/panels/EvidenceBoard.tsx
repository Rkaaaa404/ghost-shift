import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import { WITNESS_NAMES, wallClock } from '../../engine';
import { Dialog } from '../a11y/Dialog';
import { EvidenceLink } from '../components/EvidenceLink';
import { copy } from '../copy';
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
 * The pinned evidence at the cursor (13.3 to 13.8). A pin later than the
 * cursor is represented only by a count in the notice: no ID, time or summary.
 */
export const EvidenceBoard = memo(function EvidenceBoard({
  pins,
  hiddenCount,
  cursor,
  headingRef,
}: EvidenceBoardProps): React.JSX.Element {
  const { ledger } = useCaseData();
  const dispatch = useDispatch();
  const { full } = usePinState();
  const items = useRef(new Map<string, HTMLLIElement>());
  /** Where focus goes once the unpinned item has left the list. */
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

  function unpin(id: string): void {
    const at = pins.indexOf(id);
    focusNext.current = { id: pins[at + 1] ?? pins[at - 1] ?? null };
    dispatch({ type: 'unpin', id });
  }

  function onKeyDown(event: KeyboardEvent<HTMLLIElement>, id: string): void {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Delete' && event.key !== 'Backspace') return;
    event.preventDefault();
    unpin(id);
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
      {pins.length === 0 ? (
        <p className="gs-muted">{copy.board.empty}</p>
      ) : (
        <ul className="gs-board">
          {pins.map((id) => {
            const entry = ledger.byId(id);
            if (entry === undefined) return null;
            return (
              <li
                key={id}
                tabIndex={0}
                className="gs-board-item"
                ref={(el) => {
                  if (el === null) items.current.delete(id);
                  else items.current.set(id, el);
                }}
                onKeyDown={(e) => onKeyDown(e, id)}
              >
                <span className="gs-mono">{wallClock(entry.t)}</span>{' '}
                <span>{WITNESS_NAMES[entry.witness]}</span>{' '}
                <EvidenceLink id={id} /> <span>{entry.summary}</span>{' '}
                <button
                  type="button"
                  className="gs-pin"
                  aria-pressed="true"
                  aria-label={`${copy.unpin} ${id}`}
                  onClick={() => unpin(id)}
                >
                  {copy.unpin}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
});
