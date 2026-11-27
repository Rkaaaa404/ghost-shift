import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { WITNESS_NAMES } from '../../engine';
import { LiveRegions } from '../a11y/LiveRegions';
import { PanelBoundary } from '../components/PanelBoundary';
import { ShellContext } from '../components/ShellControls';
import { MAX_PINS, NOTEBOOK_ID, REPLAY_MIN_CURSOR } from '../constants';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import type { Ask } from '../narration/use-questions';
import { Notebook } from '../notebook/Notebook';
import { ForemanNote } from '../onboarding/ForemanNote';
import { GlossaryPanel } from '../onboarding/GlossaryPanel';
import { GuideContext } from '../onboarding/GuideContext';
import { HintPopover } from '../onboarding/HintPopover';
import { currentNote, highlightTargets } from '../onboarding/guide';
import type { GuideTarget } from '../onboarding/guide';
import { EvidenceDetail } from '../panels/EvidenceDetail';
import { DEFAULT_SCENE_LOADER } from '../panels/SceneSlot';
import type { SceneLoader } from '../panels/SceneSlot';
import { PinStateContext, useDispatch } from '../state/context';
import type { PinState } from '../state/context';
import { visiblePins } from '../state/selectors';
import type { GuideState, UiState } from '../state/state';
import { objectiveInput, objectiveText } from './objective';
import { ReplayDeck } from './ReplayDeck';
import { RoomView } from './RoomView';
import { TopBar } from './TopBar';
import type { Ticker } from './ticker';
import { useRoomAsk } from './use-room-ask';
import { WitnessSheet } from './witness/WitnessSheet';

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

  // Focus follows the guide (16.2, 16.6, 16.10). Starting or resuming it focuses
  // "Got it" (step 1) or "Skip guide"; skipping or closing it focuses Play/Pause;
  // a step that completes moves nothing, except that step 1's own button goes away.
  const gotIt = useRef<HTMLButtonElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const guide = state.guide;
  const previousGuide = useRef<GuideState | null>(null);
  useEffect(() => {
    const before = previousGuide.current;
    previousGuide.current = guide;
    const focusPlay = (): void => {
      if (play.current !== null && !play.current.disabled) play.current.focus();
      else slider.current?.focus();
    };
    if (guide.status === 'running') {
      const starts =
        before === null ||
        before.status !== 'running' ||
        (guide.step === 1 && guide !== before);
      if (starts) {
        (guide.step === 1 ? gotIt : skip).current?.focus();
      } else if (
        before.step === 1 &&
        guide.step === 2 &&
        document.activeElement === document.body
      ) {
        focusPlay();
      }
    } else if (
      guide.status === 'off' &&
      before !== null &&
      before.status !== 'off'
    ) {
      focusPlay();
    }
  }, [guide]);

  // The guide's highlight targets; a first-pin target the open Page cannot show moves to the Notebook button (16.4).
  const [pinMissing, setPinMissing] = useState(false);
  const guideTargets = useMemo<ReadonlySet<GuideTarget>>(() => {
    const targets = highlightTargets(guide, state.notebook);
    return targets.has('first-pin') && pinMissing
      ? new Set<GuideTarget>(['notebook-button'])
      : targets;
  }, [guide, state.notebook.open, pinMissing]);
  const note =
    guide.status === 'off' ? null : currentNote(guide, state, data.index);

  const [hintOpen, setHintOpen] = useState(false);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  // Only opens: the Menu items call these, and a second choice must not close a popover that is open.
  const openHint = useCallback(() => setHintOpen(true), []);
  const openGlossary = useCallback(() => setGlossaryOpen(true), []);

  // A one-second step onto an alarm plays its cue (Should 23.1, 24.7).
  const { cue, tape } = useContext(ShellContext);
  const polite = state.announce.polite;
  const alarmSeq = polite?.kind === 'alarm' ? polite.seq : null;
  useEffect(() => {
    if (alarmSeq !== null) cue();
    // The cue fires once per announcement.
  }, [alarmSeq]);

  // The tape loop sounds while Playback runs, and stops on pause or leaving the room (Should 30.2).
  const playing = state.playback.status === 'playing';
  useEffect(() => {
    tape(playing);
    return () => tape(false);
  }, [tape, playing]);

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

  const notebookOpen = state.notebook.open;
  useEffect(() => {
    if (!notebookOpen) setPinMissing(false);
  }, [notebookOpen]);

  // A room ask opens the Witness_Sheet and moves no focus; the Ask button of a
  // machine in the Notebook opens the same sheet (room-simplification 3.1).
  const askMachine = useRoomAsk(state, ask);
  const dispatch = useDispatch();
  // Close returns focus to the control of the witness; the Notebook_Button when
  // that control is not on screen (room-simplification 3.8).
  const closeSheet = useCallback(() => {
    const witness = state.selectedWitness;
    dispatch({ type: 'witnessPanelClosed' });
    const control =
      root.current?.querySelector<HTMLElement>(
        `main [data-gs-witness="${witness}"], main [data-gs-scene-witness="${witness}"]`,
      ) ??
      root.current?.querySelector<HTMLElement>(
        `[aria-controls="${NOTEBOOK_ID}"]`,
      );
    control?.focus();
  }, [dispatch, state.selectedWitness]);
  const side = state.witnessPanel.open
    ? 'witness'
    : notebookOpen
      ? 'notebook'
      : 'none';

  return (
    <PinStateContext.Provider value={pinState}>
      <GuideContext.Provider value={guideTargets}>
        <div ref={root} className="gs-room" data-side={side}>
          <TopBar
            objective={objective}
            seanceOffline={state.seanceOffline}
            endpoint={state.endpoint}
            notebookOpen={notebookOpen}
            replayEnabled={state.cursor >= REPLAY_MIN_CURSOR}
            stopAtAlarms={state.playback.stopAtAlarms}
            onHint={openHint}
            onGlossary={openGlossary}
            menuRef={menu}
          />
          {hintOpen ? (
            <HintPopover
              state={state}
              data={data}
              onClose={() => setHintOpen(false)}
            />
          ) : null}
          {glossaryOpen ? (
            <GlossaryPanel onClose={() => setGlossaryOpen(false)} />
          ) : null}
          <PanelBoundary heading={copy.room.title}>
            <RoomView
              state={state}
              data={data}
              ask={ask}
              sceneLoader={sceneLoader}
              guided={guide.status === 'running'}
            />
          </PanelBoundary>
          {guide.status === 'off' || note === null ? null : (
            <ForemanNote
              guide={guide}
              title={note.title}
              text={note.text}
              primaryRef={gotIt}
              skipRef={skip}
            />
          )}
          {/* Not rendered while closed, so a Cursor change touches nothing of it (25.3). */}
          {state.witnessPanel.open ? (
            <PanelBoundary
              heading={copy.witness.region(
                WITNESS_NAMES[state.selectedWitness],
              )}
            >
              <WitnessSheet
                state={state}
                data={data}
                ask={ask}
                onClose={closeSheet}
              />
            </PanelBoundary>
          ) : null}
          {notebookOpen ? (
            <Notebook
              state={state}
              data={data}
              ask={ask}
              onAskMachine={askMachine}
              onFirstPinMissing={setPinMissing}
            />
          ) : null}
          <div ref={deckSlot} className="gs-deck-slot">
            <PanelBoundary heading={copy.deck.heading}>
              <ReplayDeck
                cursor={state.cursor}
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
      </GuideContext.Provider>
    </PinStateContext.Provider>
  );
}
