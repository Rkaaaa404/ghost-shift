import { memo, useId } from 'react';
import type { KeyboardEvent, Ref } from 'react';
import { wallClock } from '../../engine';
import { RadioGroup } from '../a11y/RadioGroup';
import { VisuallyHidden } from '../a11y/VisuallyHidden';
import { PlayerTimeText } from '../components/PlayerTime';
import { PLAYBACK_SPEEDS, WINDOW_END_T } from '../constants';
import { copy } from '../copy';
import type { LedgerIndex } from '../data/ledger-index';
import { useGuideTarget } from '../onboarding/GuideContext';
import { GuideTag } from '../onboarding/GuideTag';
import { Scrubber } from '../panels/Scrubber';
import { useDispatch } from '../state/context';
import type { PlaybackState } from '../state/state';
import { TickStrip } from './TickStrip';
import type { Ticker } from './ticker';
import { usePlayback } from './use-playback';

interface ReplayDeckProps {
  cursor: number;
  /** Known_End: the latest time the player has reached (D6). */
  knownEnd: number;
  playback: PlaybackState;
  index: LedgerIndex;
  ticker: Ticker;
  /** The slider, so the room can move focus to it. */
  sliderRef?: Ref<HTMLDivElement>;
  /** The Play/Pause button, for the focus rules of the room. */
  playRef?: Ref<HTMLButtonElement>;
}

function speedOptions(guided16: boolean) {
  return PLAYBACK_SPEEDS.map((speed, i) => ({
    value: String(speed),
    label: copy.deck.speeds[i] ?? `${speed}x`,
    data: {
      'data-gs-speed': String(speed),
      ...(guided16 && speed === 16 ? { 'data-guide-active': '' } : {}),
    } as Readonly<Record<`data-${string}`, string>>,
  }));
}

/**
 * The tape-deck controls (Requirement 5): transport, speed, Known_End jump,
 * the Big_Clock, the track with its alarm ticks and the key list. The deck
 * holds no text field, so K is safe from any control inside it (R6).
 */
export const ReplayDeck = memo(function ReplayDeck({
  cursor,
  knownEnd,
  playback,
  index,
  ticker,
  sliderRef,
  playRef,
}: ReplayDeckProps): React.JSX.Element {
  const dispatch = useDispatch();
  const headingId = useId();
  usePlayback({ playback, cursor, dispatch, ticker });
  const rewindGuide = useGuideTarget('rewind');
  const playGuide = useGuideTarget('play');
  const speedGuide = useGuideTarget('speed-16');
  const backGuide = useGuideTarget('step-back');
  const trackGuide = useGuideTarget('track');

  const atEnd = cursor >= WINDOW_END_T;
  const playing = playback.status === 'playing';
  const toggle = (): void => dispatch({ type: 'playToggled' });

  // K works from any deck control. The slider handles its own keys and marks
  // them as handled, so a handled event is not toggled twice.
  const onKeyDown = (e: KeyboardEvent<HTMLElement>): void => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'k' || e.key === 'K') {
      e.preventDefault();
      toggle();
    }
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
          aria-label={copy.deck.rewindName}
          {...rewindGuide}
          onClick={() => dispatch({ type: 'cursorSet', t: 0 })}
        >
          <span aria-hidden="true">⏮</span>{' '}
          <span className="gs-deck-label">{copy.deck.rewind}</span>
        </button>
        <button
          type="button"
          aria-label={copy.deck.backName}
          {...backGuide}
          onClick={() => dispatch({ type: 'cursorStepped', delta: -1 })}
        >
          <span aria-hidden="true">◀</span>{' '}
          <span className="gs-deck-label">{copy.deck.back}</span>
        </button>
        <GuideTag target="step-back" />
        <button
          ref={playRef}
          type="button"
          className="gs-deck-play"
          disabled={atEnd}
          {...playGuide}
          onClick={toggle}
        >
          <span aria-hidden="true">{playGlyph}</span> {playText}
        </button>
        <GuideTag target="play" />
        <button
          type="button"
          aria-label={copy.deck.forwardName}
          onClick={() => dispatch({ type: 'cursorStepped', delta: 1 })}
        >
          <span className="gs-deck-label">{copy.deck.forward}</span>{' '}
          <span aria-hidden="true">▶</span>
        </button>
        <button
          type="button"
          disabled={cursor === knownEnd}
          onClick={(e) => {
            dispatch({ type: 'knownEndJump' });
            // The button disables itself at Known_End, so focus moves to the
            // Track and does not fall to the page, as "Return to" did.
            e.currentTarget
              .closest('.gs-deck')
              ?.querySelector<HTMLElement>('[role="slider"]')
              ?.focus();
          }}
        >
          <PlayerTimeText
            template={copy.deck.jumpTo}
            time={wallClock(knownEnd)}
          />
        </button>
        <RadioGroup
          label={copy.deck.speed}
          options={speedOptions('data-guide-active' in speedGuide)}
          value={String(playback.speed)}
          onChange={(v) => {
            const speed = PLAYBACK_SPEEDS.find((s) => String(s) === v);
            if (speed !== undefined) dispatch({ type: 'speedSet', speed });
          }}
        />
        <button
          type="button"
          aria-label={copy.deck.previousEvent}
          disabled={index.previousEventT(cursor) === null}
          onClick={() => dispatch({ type: 'previousEvent' })}
        >
          <span aria-hidden="true">[</span>{' '}
          <span className="gs-deck-label">{copy.deck.previousEvent}</span>
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={playback.stopAtAlarms}
          onClick={() => dispatch({ type: 'stopAtAlarmsToggled' })}
        >
          {copy.deck.stopAtAlarms}
        </button>
        <div className="gs-deck-clock">
          <p className="gs-bigclock gs-mono">{wallClock(cursor)}</p>
          <p className="gs-deck-window gs-muted gs-mono">{copy.deck.window}</p>
        </div>
      </div>
      <div className="gs-deck-track" {...trackGuide}>
        <Scrubber
          chrome="track"
          cursor={cursor}
          hasPrevious={index.previousEventT(cursor) !== null}
          sliderRef={sliderRef}
          onTogglePlay={toggle}
        />
        <TickStrip cursor={cursor} index={index} />
      </div>
      <p id="gs-deck-keys" className="gs-deck-keys gs-muted">
        <VisuallyHidden>{copy.deck.heading}: </VisuallyHidden>
        {copy.deck.keys}
      </p>
    </section>
  );
});
