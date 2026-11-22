import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Witness } from '../../sim';
import { LiveRegions } from '../a11y/LiveRegions';
import { PanelBoundary } from '../components/PanelBoundary';
import { ShellContext } from '../components/ShellControls';
import { MAX_PINS, NOTEBOOK_ID, REPLAY_MIN_CURSOR } from '../constants';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import type { Ask } from '../narration/use-questions';
import { Notebook } from '../notebook/Notebook';
import { EvidenceDetail } from '../panels/EvidenceDetail';
import { DEFAULT_SCENE_LOADER } from '../panels/SceneSlot';
import type { SceneLoader } from '../panels/SceneSlot';
import { PinStateContext } from '../state/context';
import type { PinState } from '../state/context';
import { knownEnd, visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';
import { objectiveInput, objectiveText } from './objective';
import { ReplayDeck } from './ReplayDeck';
import { RoomView } from './RoomView';
import { TopBar } from './TopBar';
import type { Ticker } from './ticker';
import { useRoomAsk } from './use-room-ask';

interface RoomScreenProps {
  state: UiState;
  data: CaseData;
  ask: Ask;
  ticker: Ticker;
  /** Test-only scene loader; production code leaves it unset. */
  sceneLoader?: SceneLoader;
  /** Where focus goes when the screen mounts: Play/Pause, or the Menu button after a replay of the cold open (5.12). */
  initialFocus?: 'play' | 'menu';
}

// The Hint and Glossary popovers come with the onboarding UI (tasks 11.5, 11.6).
const NOOP = (): void => undefined;

/**
 * The Room_Screen (Requirement 1): the only investigation screen. A grid of
 * the Top_Bar, the Room_View, the Notebook, the Foreman_Note row and the
 * Replay_Deck, with the providers, the focus rules and the live regions. The
 * Room_View and the deck sit in their own error boundary, and each Notebook
 * Page in its own (1.8, D23).
 */
export function RoomScreen({
  state,
  data,
  ask,
  ticker,
  sceneLoader = DEFAULT_SCENE_LOADER,
  initialFocus = 'play',
}: RoomScreenProps): React.JSX.Element {
  const root = useRef<HTMLDivElement>(null);
  const deckSlot = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLDivElement>(null);
  const play = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLButtonElement>(null);

  // After the cold open Play/Pause takes focus; after a replay of it, the Menu button (5.12).
  useEffect(() => {
    if (initialFocus === 'menu') {
      menu.current?.focus();
    } else if (play.current !== null && !play.current.disabled) {
      play.current.focus();
    } else {
      slider.current?.focus();
    }
    // Only at mount.
  }, []);

  // A one-second step onto an alarm plays its cue (Should 23.1, 24.7).
  const { cue } = useContext(ShellContext);
  const polite = state.announce.polite;
  const alarmSeq = polite?.kind === 'alarm' ? polite.seq : null;
  useEffect(() => {
    if (alarmSeq !== null) cue();
    // The cue fires once per announcement.
  }, [alarmSeq]);

  // The deck height limits the popovers, so none can cover the deck (18.9).
  useEffect(() => {
    const slot = deckSlot.current;
    const host = root.current;
    if (slot === null || host === null || typeof ResizeObserver === 'undefined')
      return undefined;
    const observer = new ResizeObserver((entries) => {
      const height = entries[0]?.contentRect.height;
      if (height !== undefined)
        host.style.setProperty('--gs-deck-height', `${Math.ceil(height)}px`);
    });
    observer.observe(slot);
    return () => observer.disconnect();
  }, []);

  const pins = useMemo(
    () => visiblePins(state, data.index),
    [state.pinSet, state.cursor, data.index],
  );
  // Keyed by the content of Visible_Pins, so a cursor step that changes no pin
  // leaves the context value alone and re-renders no Pin control (21.2).
  const pinKey = pins.join('|');
  const full = state.pinSet.length >= MAX_PINS;
  const pinState = useMemo<PinState>(
    () => ({ pinned: new Set(pins), full }),
    // pins is covered by pinKey.
    [pinKey, full],
  );

  const objective = objectiveText(objectiveInput(state, data.index));

  // A room ask that opens the Notebook keeps focus on the control used (D17).
  const [roomOpened, setRoomOpened] = useState(false);
  const notebookOpen = state.notebook.open;
  useEffect(() => {
    if (!notebookOpen) setRoomOpened(false);
  }, [notebookOpen]);
  const onRoomAsk = useCallback(() => setRoomOpened(true), []);

  // "Ask" on a Machine_Card unmounts its own button, so focus moves to the
  // selected tab, whether a Question went out or an exchange was shown (D17).
  const askMachine = useRoomAsk(state, ask);
  const [tabFocus, setTabFocus] = useState(0);
  const onAskMachine = useCallback(
    (witness: Witness) => {
      askMachine(witness);
      setTabFocus((n) => n + 1);
    },
    [askMachine],
  );
  useEffect(() => {
    if (tabFocus === 0) return;
    document
      .querySelector<HTMLElement>(
        `#${NOTEBOOK_ID} [role="tab"][aria-selected="true"]`,
      )
      ?.focus();
  }, [tabFocus]);

  return (
    <PinStateContext.Provider value={pinState}>
      <div
        ref={root}
        className="gs-room"
        data-notebook={notebookOpen ? 'open' : 'closed'}
      >
        <TopBar
          objective={objective}
          seanceOffline={state.seanceOffline}
          endpoint={state.endpoint}
          notebookOpen={notebookOpen}
          replayEnabled={state.cursor >= REPLAY_MIN_CURSOR}
          onHint={NOOP}
          onGlossary={NOOP}
          menuRef={menu}
        />
        <PanelBoundary heading={copy.room.title}>
          <RoomView
            state={state}
            data={data}
            ask={ask}
            sceneLoader={sceneLoader}
            onRoomAsk={onRoomAsk}
          />
        </PanelBoundary>
        {/* Not rendered while closed, so a Cursor change touches nothing of it (25.3). */}
        {notebookOpen ? (
          <Notebook
            state={state}
            data={data}
            ask={ask}
            onAskMachine={onAskMachine}
            moveFocus={!roomOpened}
          />
        ) : null}
        <div ref={deckSlot} className="gs-deck-slot">
          <PanelBoundary heading={copy.deck.heading}>
            <ReplayDeck
              cursor={state.cursor}
              knownEnd={knownEnd(state)}
              playback={state.playback}
              index={data.index}
              ticker={ticker}
              sliderRef={slider}
              playRef={play}
            />
          </PanelBoundary>
        </div>
        {state.detail === null ? null : (
          <EvidenceDetail id={state.detail.id} cursor={state.cursor} />
        )}
        <LiveRegions
          polite={state.announce.polite}
          verdict={state.announce.verdict}
        />
      </div>
    </PinStateContext.Provider>
  );
}
