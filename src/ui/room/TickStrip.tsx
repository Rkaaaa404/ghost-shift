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

interface Marker {
  t: number;
  /** The text read by assistive technology: time, then what happened. */
  name: string;
  /** The visible label, for example "ALM-2, ALM-3". */
  label: string;
  /** The shape in front of the label, so a marker is never colour alone. */
  glyph: string;
  className: string;
}

/**
 * One toolbar of markers: one tab stop with arrow keys (7.5). A marker is a
 * button with a shape and a text label; activating it jumps back to it, and the
 * reducer pauses first (7.4).
 */
function MarkerRow({
  markers,
  toolbarLabel,
  className,
}: {
  markers: readonly Marker[];
  toolbarLabel: string;
  className: string;
}): React.JSX.Element {
  const dispatch = useDispatch();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [focused, setFocused] = useState(0);
  const tabbable = Math.min(focused, Math.max(markers.length - 1, 0));

  function move(to: number): void {
    if (markers.length === 0) return;
    const next = (to + markers.length) % markers.length;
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
        move(markers.length - 1);
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  return (
    <div role="toolbar" aria-label={toolbarLabel} className={className}>
      {markers.map((marker, i) => (
        <button
          key={marker.t}
          ref={(el) => {
            buttons.current[i] = el;
          }}
          type="button"
          className={marker.className}
          style={{ left: `${(marker.t / WINDOW_END_T) * 100}%` }}
          tabIndex={i === tabbable ? 0 : -1}
          aria-label={marker.name}
          onFocus={() => setFocused(i)}
          onKeyDown={(e) => onKeyDown(e, i)}
          onClick={() => dispatch({ type: 'eventJump', t: marker.t })}
        >
          <span aria-hidden="true">{marker.glyph}</span>{' '}
          <span aria-hidden="true">{marker.label}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * One marker per alarm time, up to the Cursor and no later (7.1, 7.2). Shift
 * notes written during the window (t from 0 to the Cursor) get their own row
 * of ◆ markers labelled "NOTE-2" (Should 30.3). The note before the window has
 * no place on the tape, so it is not marked.
 */
export const TickStrip = memo(function TickStrip({
  cursor,
  index,
}: {
  cursor: number;
  index: LedgerIndex;
}): React.JSX.Element {
  const alarms: Marker[] = visibleAlarmTicks(index, cursor).map((tick) => ({
    t: tick.t,
    name: copy.deck.tickName(
      wallClock(tick.t),
      tick.entries.map((a) => a.summary).join(', '),
    ),
    label: tick.entries.map((a) => shortId(a.id)).join(', '),
    glyph: copy.glyph.alarm,
    className: 'gs-tick',
  }));
  // Two notes at one second share a marker, like alarms do.
  const notes: Marker[] = [];
  for (const note of index.notesUpTo(cursor)) {
    if (note.t < 0 || note.t > cursor) continue;
    const last = notes[notes.length - 1];
    if (last !== undefined && last.t === note.t) {
      last.name = `${last.name}, ${note.summary}`;
      last.label = `${last.label}, ${shortId(note.id)}`;
    } else {
      notes.push({
        t: note.t,
        name: copy.deck.tickName(wallClock(note.t), note.summary),
        label: shortId(note.id),
        glyph: copy.glyph.note,
        className: 'gs-tick gs-tick-note',
      });
    }
  }

  return (
    <>
      <MarkerRow
        markers={alarms}
        toolbarLabel={copy.deck.ticks}
        className="gs-ticks"
      />
      {notes.length === 0 ? null : (
        <MarkerRow
          markers={notes}
          toolbarLabel={copy.deck.noteTicks}
          className="gs-ticks gs-ticks-notes"
        />
      )}
    </>
  );
});
