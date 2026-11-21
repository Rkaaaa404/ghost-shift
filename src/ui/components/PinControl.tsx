import { copy } from '../copy';
import { useDispatch, usePinState } from '../state/context';

/**
 * Pins or unpins one entry. `aria-pressed` is true only for an ID in
 * Visible_Pins; pinning is disabled while the board holds 64 IDs (13.1, 13.5).
 * Render it only for entries with t <= cursor.
 */
export function PinControl({ id }: { id: string }): React.JSX.Element {
  const dispatch = useDispatch();
  const { pinned, full } = usePinState();
  const isPinned = pinned.has(id);
  const label = isPinned ? copy.unpin : copy.pin;
  return (
    <button
      type="button"
      className="gs-pin"
      aria-pressed={isPinned}
      aria-label={`${label} ${id}`}
      disabled={!isPinned && full}
      onClick={() => dispatch({ type: isPinned ? 'unpin' : 'pin', id })}
    >
      {label}
    </button>
  );
}
