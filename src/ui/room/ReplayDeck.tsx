import { memo, useId } from 'react';
import type { KeyboardEvent, Ref } from 'react';
import { wallClock } from '../../engine';
import { PLAYBACK_SPEEDS, WINDOW_END_T } from '../constants';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { useGuideTarget } from '../onboarding/GuideContext';
import { GuideTag } from '../onboarding/GuideTag';
import { Scrubber } from '../panels/Scrubber';
import { useDispatch } from '../state/context';
import type { PlaybackSpeed, PlaybackState } from '../state/state';
import { TickStrip } from './TickStrip';
import { deckKeyAction, type DeckKeyTarget } from './deck-keys';
import type { Ticker } from './ticker';
import { usePlayback } from './use-playback';

interface ReplayDeckProps {
  cursor: number;
  playback: PlaybackState;
  index: LedgerIndex;
  ticker: Ticker;
  /** The slider, so the room can move focus to it. */
  sliderRef?: Ref<HTMLDivElement>;
  /** The Play/Pause button, for the focus rules of the room. */
  playRef?: Ref<HTMLButtonElement>;
}

/** Input types that take no typed text, so a Deck_Shortcut still works on them (6.6). */
const NON_TEXT_INPUT_TYPES: ReadonlySet<string> = new Set([
  'button',
  'checkbox',
  'radio',
  'range',
  'submit',
  'reset',
]);

/** The kind of element a key was pressed on, for `deckKeyAction`. */
function deckKeyTarget(target: EventTarget): DeckKeyTarget {
  const el = target as HTMLElement;
  if (el.isContentEditable || el.tagName === 'TEXTAREA') return 'text';
  if (el.tagName === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return NON_TEXT_INPUT_TYPES.has(type) ? 'other' : 'text';
  }
  if (el.getAttribute('role') === 'slider') return 'slider';
  if (el.tagName === 'BUTTON') return 'button';
  return 'other';
}

/** The text of a speed: "1x", "4x" or "16x". */
function speedText(speed: PlaybackSpeed): string {
  return copy.deck.speeds[PLAYBACK_SPEEDS.indexOf(speed)] ?? `${speed}x`;
}

/** The speed after `speed` in the order 1x, 4x, 16x, wrapping to 1x (D8). */
function nextSpeed(speed: PlaybackSpeed): PlaybackSpeed {
  const i = PLAYBACK_SPEEDS.indexOf(speed);
  return (
    PLAYBACK_SPEEDS[(i + 1) % PLAYBACK_SPEEDS.length] ?? PLAYBACK_SPEEDS[0]
  );
}

/**
 * The tape-deck controls (Requirement 5): Play/Pause, the Speed_Button, the
 * Big_Clock, the track with its alarm ticks, and a visually hidden key list.
 * The deck holds no text field, so the Deck_Shortcuts work from any control
 * in it (6.2).
 */
export const ReplayDeck = memo(function ReplayDeck({
  cursor,
  playback,
  index,
  ticker,
  sliderRef,
  playRef,
}: ReplayDeckProps): React.JSX.Element {
  const dispatch = useDispatch();
  const headingId = useId();
  usePlayback({ playback, cursor, dispatch, ticker });
  const playGuide = useGuideTarget('play');
  const speedGuide = useGuideTarget('speed');
  const trackGuide = useGuideTarget('track');

  const atEnd = cursor >= WINDOW_END_T;
  const atStart = cursor <= 0;
  const playing = playback.status === 'playing';
  const toggle = (): void => dispatch({ type: 'playToggled' });
  const next = nextSpeed(playback.speed);

  // Rewind, −1 s and +1 s send the actions `deckKeyAction` sends for Home and the arrows,
  // so a click and a key share one rule (5.3). Disabled at the ends; the name says so (5.4).
  const rewindName = atStart
    ? `${copy.deck.rewindName}${copy.deck.atStart}`
    : copy.deck.rewindName;
  const backName = atStart
    ? `${copy.deck.backName}${copy.deck.atStart}`
    : copy.deck.backName;
  const forwardName = atEnd
    ? `${copy.deck.forwardName}${copy.deck.atEnd}`
    : copy.deck.forwardName;

  // The Deck_Shortcuts (6.2). The slider and the alarm ticks handle their own
  // keys and mark them as handled, so a handled event is not applied twice.
  const onKeyDown = (e: KeyboardEvent<HTMLElement>): void => {
    if (e.defaultPrevented) return;
    const action = deckKeyAction({
      key: e.key,
      shiftKey: e.shiftKey,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      altKey: e.altKey,
      target: deckKeyTarget(e.target),
    });
    if (action === null) return;
    e.preventDefault();
    dispatch(action);
  };

  const playGlyph = atEnd ? '■' : playing ? '❚❚' : '▶';
  const playText = atEnd
    ? copy.deck.endOfTape
    : playing
      ? copy.deck.pause
      : copy.deck.play;

  return (
    <section
      aria-labelledby={headingId}
      className="gs-deck"
      onKeyDown={onKeyDown}
    >
      <h2 id={headingId} className="gs-visually-hidden">
        {copy.deck.heading}
      </h2>
      <div className="gs-deck-row">
        <button
          type="button"
          className="gs-deck-step"
          aria-label={rewindName}
          disabled={atStart}
          onClick={() => dispatch({ type: 'cursorSet', t: 0 })}
        >
          {copy.deck.rewind}
        </button>
        <button
          type="button"
          className="gs-deck-step"
          aria-label={backName}
          disabled={atStart}
          onClick={() => dispatch({ type: 'cursorStepped', delta: -1 })}
        >
          {copy.deck.back}
        </button>
        <button
          ref={playRef}
          type="button"
          className="gs-deck-play gs-primary"
          disabled={atEnd}
          {...playGuide}
          onClick={toggle}
        >
          <span aria-hidden="true">{playGlyph}</span> {playText}
        </button>
        <button
          type="button"
          className="gs-deck-step"
          aria-label={forwardName}
          disabled={atEnd}
          onClick={() => dispatch({ type: 'cursorStepped', delta: 1 })}
        >
          {copy.deck.forward}
        </button>
        <GuideTag target="play" />
        <button
          type="button"
          aria-label={copy.deck.speedName(
            speedText(playback.speed),
            speedText(next),
          )}
          {...speedGuide}
          onClick={() => dispatch({ type: 'speedSet', speed: next })}
        >
          {speedText(playback.speed)}
        </button>
        <div className="gs-deck-clock">
          <p className="gs-bigclock gs-mono">{wallClock(cursor)}</p>
          <p className="gs-deck-window gs-muted gs-mono">{copy.deck.window}</p>
          {playback.stopAtAlarms ? (
            <p className="gs-deck-window gs-muted">
              {copy.deck.stopAtAlarmsFlag}
            </p>
          ) : null}
        </div>
      </div>
      <GuideTag target="track" />
      <div className="gs-deck-track" {...trackGuide}>
        <Scrubber cursor={cursor} sliderRef={sliderRef} onTogglePlay={toggle} />
        <TickStrip cursor={cursor} index={index} />
      </div>
      <p id="gs-deck-keys" className="gs-visually-hidden">
        {copy.deck.keys}
      </p>
    </section>
  );
});
