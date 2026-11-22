import { useEffect, useRef } from 'react';
import type { Dispatch } from 'react';
import { WINDOW_END_T } from '../constants';
import type { Action } from '../state/actions';
import type { PlaybackSpeed, PlaybackState } from '../state/state';
import type { Ticker } from './ticker';

export interface PlaybackOrigin {
  ms: number;
  cursor: number;
}

/** The cursor playback should show at `nowMs`: whole seconds of tape since the origin (6.2). */
export function dueCursor(
  origin: PlaybackOrigin,
  nowMs: number,
  speed: PlaybackSpeed,
): number {
  const elapsed = Math.max(0, nowMs - origin.ms);
  return Math.min(
    WINDOW_END_T,
    origin.cursor + Math.floor((elapsed * speed) / 1000),
  );
}

interface PlaybackParams {
  playback: PlaybackState;
  cursor: number;
  dispatch: Dispatch<Action>;
  ticker: Ticker;
}

/**
 * Drives `playbackTick` from elapsed time (D3). Each frame dispatches at most
 * one tick, so a late frame catches up one second per frame and never skips a
 * second (R4, 25.2). No clock value enters an action (6.10).
 */
export function usePlayback({
  playback,
  cursor,
  dispatch,
  ticker,
}: PlaybackParams): void {
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;
  const { status, speed } = playback;

  useEffect(() => {
    if (status !== 'playing') return undefined;
    let origin: PlaybackOrigin = {
      ms: ticker.now(),
      cursor: cursorRef.current,
    };
    // The cursor this loop expects to see next: what it set or last saw.
    let seen = cursorRef.current;
    let id = 0;
    const frame = (): void => {
      const now = ticker.now();
      const current = cursorRef.current;
      // A cursor that moved by anything but our own tick restarts the clock.
      if (current !== seen) {
        origin = { ms: now, cursor: current };
        seen = current;
      }
      if (dueCursor(origin, now, speed) > current) {
        dispatch({ type: 'playbackTick' });
        // The reducer moves exactly one second, so do not wait for the render.
        cursorRef.current = current + 1;
        seen = current + 1;
      }
      id = ticker.request(frame);
    };
    id = ticker.request(frame);
    return () => {
      ticker.cancel(id);
    };
  }, [status, speed, dispatch, ticker]);

  // A hidden document pauses; nothing resumes on return (6.5).
  useEffect(() => {
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') {
        dispatch({ type: 'playbackPaused' });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [dispatch]);
}
