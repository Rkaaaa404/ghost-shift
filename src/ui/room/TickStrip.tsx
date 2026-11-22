import { memo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { wallClock } from '../../engine';
import { WINDOW_END_T } from '../constants';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { useDispatch } from '../state/context';
import { visibleAlarmTicks } from '../state/selectors';

/** "EV-ALM-2" is shown as "ALM-2". */
function shortId(id: string): string {
  return id.replace(/^EV-/, '');
}

/**
 * One marker per alarm time, up to the Cursor and no later (7.1, 7.2). A
 * marker is a button with a shape and a text label, so it is never colour
 * alone. The strip is one tab stop with arrow keys (7.5); activating a marker
 * jumps back to it, and the reducer pauses first (7.4).
 */
export const TickStrip = memo(function TickStrip({
  cursor,
  index,
}: {
  cursor: number;
  index: LedgerIndex;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const ticks = visibleAlarmTicks(index, cursor);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [focused, setFocused] = useState(0);
  const tabbable = Math.min(focused, Math.max(ticks.length - 1, 0));

  function move(to: number): void {
    if (ticks.length === 0) return;
    const next = (to + ticks.length) % ticks.length;
    setFocused(next);
    buttons.current[next]?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, i: number): void {
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        move(i + 1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        move(i - 1);
        break;
      case 'Home':
        move(0);
        break;
      case 'End':
        move(ticks.length - 1);
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  return (
    <div role="toolbar" aria-label={copy.deck.ticks} className="gs-ticks">
      {ticks.map((tick, i) => (
        <button
          key={tick.t}
          ref={(el) => {
            buttons.current[i] = el;
          }}
          type="button"
          className="gs-tick"
          style={{ left: `${(tick.t / WINDOW_END_T) * 100}%` }}
          tabIndex={i === tabbable ? 0 : -1}
          aria-label={copy.deck.tickName(
            wallClock(tick.t),
            tick.entries.map((a) => a.summary).join(', '),
          )}
          onFocus={() => setFocused(i)}
          onKeyDown={(e) => onKeyDown(e, i)}
          onClick={() => dispatch({ type: 'eventJump', t: tick.t })}
        >
          <span aria-hidden="true">{copy.glyph.alarm}</span>{' '}
          <span aria-hidden="true">
            {tick.entries.map((a) => shortId(a.id)).join(', ')}
          </span>
        </button>
      ))}
    </div>
  );
});
