import { memo, useCallback, useEffect, useRef } from 'react';
import type { KeyboardEvent, PointerEvent, Ref } from 'react';
import { wallClock } from '../../engine';
import { WINDOW_END_T } from '../constants';
import { copy } from '../copy';
import { useDispatch } from '../state/context';

interface ScrubberProps {
  cursor: number;
  /** An event earlier than the cursor exists. */
  hasPrevious: boolean;
  /** The slider element, so the app can move focus to it after the cold open. */
  sliderRef?: Ref<HTMLDivElement>;
  /** 'track' renders only the slider; the Replay_Deck supplies the rest (default 'full'). */
  chrome?: 'full' | 'track';
  /** Space and K on the slider call this (5.9). */
  onTogglePlay?: () => void;
}

/** The step in seconds for a key, or null when the key is not a step key. */
function stepForKey(e: KeyboardEvent): number | null {
  const unit = e.shiftKey ? 10 : 1;
  switch (e.key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return -unit;
    case 'ArrowRight':
    case 'ArrowUp':
      return unit;
    case 'PageDown':
      return -60;
    case 'PageUp':
      return 60;
    default:
      return null;
  }
}

/** Seconds from the start of the window for a pointer x position on the track. */
function timeFromPointer(e: PointerEvent<HTMLDivElement>): number | null {
  const rect = e.currentTarget.getBoundingClientRect();
  if (rect.width <= 0) return null;
  const t = Math.round(((e.clientX - rect.left) / rect.width) * WINDOW_END_T);
  return Math.min(WINDOW_END_T, Math.max(0, t));
}

/**
 * The time slider (4.2 to 4.8). Single-key shortcuts are bound on the slider
 * element only (18.2). Pointer drags send at most one `cursorSet` per frame.
 */
export const Scrubber = memo(function Scrubber({
  cursor,
  hasPrevious,
  sliderRef,
  chrome = 'full',
  onTogglePlay,
}: ScrubberProps): React.JSX.Element {
  const dispatch = useDispatch();
  const pendingT = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  const dragging = useRef(false);
  const latestCursor = useRef(cursor);
  latestCursor.current = cursor;

  const flush = useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    const t = pendingT.current;
    pendingT.current = null;
    if (t !== null && t !== latestCursor.current) {
      dispatch({ type: 'cursorSet', t });
    }
  }, [dispatch]);

  const schedule = useCallback(
    (t: number) => {
      pendingT.current = t;
      if (frame.current === null) {
        frame.current = requestAnimationFrame(() => {
          frame.current = null;
          flush();
        });
      }
    },
    [flush],
  );

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step = stepForKey(e);
    if (step !== null) {
      e.preventDefault();
      dispatch({ type: 'cursorStepped', delta: step });
      return;
    }
    switch (e.key) {
      case 'Home':
        e.preventDefault();
        dispatch({ type: 'cursorSet', t: 0 });
        break;
      case 'End':
        e.preventDefault();
        dispatch({ type: 'cursorSet', t: WINDOW_END_T });
        break;
      case '[':
        e.preventDefault();
        dispatch({ type: 'previousEvent' });
        break;
      case ' ':
      case 'k':
      case 'K':
        if (onTogglePlay !== undefined) {
          e.preventDefault();
          onTogglePlay();
        }
        break;
      default:
        break;
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>): void => {
    const t = timeFromPointer(e);
    if (t === null) return;
    dragging.current = true;
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    schedule(t);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>): void => {
    if (!dragging.current) return;
    const t = timeFromPointer(e);
    if (t !== null) schedule(t);
  };

  const onPointerEnd = (e: PointerEvent<HTMLDivElement>): void => {
    if (!dragging.current) return;
    dragging.current = false;
    flush();
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const percent = (cursor / WINDOW_END_T) * 100;
  const track = (
    <div
      role="slider"
      tabIndex={0}
      ref={sliderRef}
      className="gs-scrub-track"
      aria-label={copy.scrub.label}
      aria-valuemin={0}
      aria-valuemax={WINDOW_END_T}
      aria-valuenow={cursor}
      aria-valuetext={wallClock(cursor)}
      aria-describedby={chrome === 'track' ? 'gs-deck-keys' : 'gs-scrub-help'}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      <span
        className="gs-scrub-thumb"
        style={{ left: `${percent}%` }}
        aria-hidden="true"
      />
    </div>
  );
  if (chrome === 'track') return track;
  return (
    <div className="gs-scrubber">
      <p className="gs-scrub-time gs-mono">
        <span className="gs-scrub-clock">{wallClock(cursor)}</span>
      </p>
      {track}
      <p className="gs-scrub-bounds gs-muted gs-mono">
        <span>{copy.scrub.start}</span>
        <span>{copy.scrub.end}</span>
      </p>
      <div className="gs-scrub-buttons">
        <button
          type="button"
          onClick={() => dispatch({ type: 'cursorStepped', delta: -1 })}
        >
          {copy.scrub.back}
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: 'cursorStepped', delta: 1 })}
        >
          {copy.scrub.forward}
        </button>
        <button
          type="button"
          disabled={!hasPrevious}
          onClick={() => dispatch({ type: 'previousEvent' })}
        >
          {copy.scrub.previousEvent}
        </button>
      </div>
      <p id="gs-scrub-help" className="gs-muted">
        {copy.scrub.help}
      </p>
    </div>
  );
});
