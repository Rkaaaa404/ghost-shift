import { useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { LiveRegions } from '../a11y/LiveRegions';
import { useReducedMotion } from '../a11y/use-reduced-motion';
import { Panel } from '../components/Panel';
import { PlayerTimeText } from '../components/PlayerTime';
import {
  AboutButton,
  ReduceEffectsSwitch,
  ReplayColdOpenButton,
  ShellContext,
  SoundControl,
} from '../components/ShellControls';
import { PanelBoundary } from '../components/PanelBoundary';
import { SimulatedLabel } from '../components/SimulatedLabel';
import { MAX_PINS, REPLAY_MIN_CURSOR } from '../constants';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import { PinStateContext, useDispatch } from '../state/context';
import { deriveSceneViewModel } from '../scene-model';
import { DEFAULT_SCENE_LOADER, SceneSlot } from '../panels/SceneSlot';
import type { SceneLoader } from '../panels/SceneSlot';
import type { PinState } from '../state/context';
import { EventList } from '../panels/EventList';
import { Scrubber } from '../panels/Scrubber';
import { CHART_CODES, TREND_CODES } from '../panels/charts/axes';
import { SignalChart } from '../panels/charts/SignalChart';
import { TrendChart } from '../panels/charts/TrendChart';
import { AccusationPanel } from '../panels/AccusationPanel';
import { AlarmLog } from '../panels/AlarmLog';
import { CoronerView } from '../panels/CoronerView';
import { EvidenceBoard } from '../panels/EvidenceBoard';
import { EvidenceDetail } from '../panels/EvidenceDetail';
import { NotesPanel } from '../panels/NotesPanel';
import { SeanceSwitch } from '../panels/SeanceSwitch';
import { TestimonyView } from '../panels/TestimonyView';
import { WitnessPanel } from '../panels/WitnessPanel';
import { StatusPanel } from '../panels/StatusPanel';
import { VerdictPanel } from '../panels/VerdictPanel';
import { WireTapPanel } from '../panels/WireTapPanel';
import { wallClock } from '../../engine';
import type { Witness } from '../../sim';
import type { Ask } from '../narration/use-questions';
import { hiddenPinCount, visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';

interface InvestigationLayerProps {
  state: UiState;
  data: CaseData;
  ask: Ask;
  /** Test-only scene loader; production code leaves it unset. */
  sceneLoader?: SceneLoader;
  /** Where focus goes when the layer mounts: the Scrubber, or the replay button after a replay of the cold open. */
  initialFocus?: 'scrubber' | 'replay';
}

/**
 * The investigation layer: one named region per panel, each in its own error
 * boundary (1.1, 1.5). Later tasks fill the panel bodies.
 */
export function InvestigationLayer({
  state,
  data,
  ask,
  sceneLoader = DEFAULT_SCENE_LOADER,
  initialFocus = 'scrubber',
}: InvestigationLayerProps): React.JSX.Element {
  const slider = useRef<HTMLDivElement>(null);
  const replayHost = useRef<HTMLSpanElement>(null);
  const boardHeading = useRef<HTMLHeadingElement>(null);
  const verdictHeading = useRef<HTMLHeadingElement>(null);
  const coronerHeading = useRef<HTMLHeadingElement>(null);

  // After the cold open the Scrubber takes focus (3.3).
  useEffect(() => {
    if (initialFocus === 'replay') {
      replayHost.current?.querySelector('button')?.focus();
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

  const dispatch = useDispatch();
  const reducedMotion = useReducedMotion();
  // The model is derived only when a scene could attach (16.7).
  const sceneModel = useMemo(
    () =>
      sceneLoader === undefined
        ? undefined
        : deriveSceneViewModel(data.ledger, state.cursor, {
            phase: 'investigation',
            reducedMotion,
            selectedWitness: state.selectedWitness,
          }),
    [
      sceneLoader,
      data.ledger,
      state.cursor,
      state.selectedWitness,
      reducedMotion,
    ],
  );
  // Same handler as a Witness_List choice, and it moves no focus (16.7, 18.4).
  const onSelectWitness = useCallback(
    (witness: Witness) => {
      dispatch({ type: 'witnessSelected', witness });
      ask({ intent: 'observe' }, witness);
    },
    [dispatch, ask],
  );

  const pins = useMemo(
    () => visiblePins(state, data.index),
    [state.pinSet, state.cursor, data.index],
  );
  const hidden = hiddenPinCount(state, data.index);
  // Keyed by the content of Visible_Pins, so a cursor step that changes no pin
  // leaves the context value alone and re-renders no Pin control (21.2).
  const pinKey = pins.join('|');
  const full = state.pinSet.length >= MAX_PINS;
  const pinState = useMemo<PinState>(
    () => ({ pinned: new Set(pins), full }),
    // pins is covered by pinKey.
    [pinKey, full],
  );

  return (
    <PinStateContext.Provider value={pinState}>
      <div className="gs-layer">
        <header className="gs-header">
          <h1>{copy.appTitle}</h1>
          <SimulatedLabel />
          <SeanceSwitch
            offline={state.seanceOffline}
            endpoint={state.endpoint}
          />
          <SoundControl />
          <ReduceEffectsSwitch />
          <span ref={replayHost}>
            <ReplayColdOpenButton enabled={state.cursor >= REPLAY_MIN_CURSOR} />
          </span>
          <AboutButton />
        </header>
        <main className="gs-main">
          <SceneSlot
            model={sceneModel}
            onSelectWitness={onSelectWitness}
            loader={sceneLoader}
          />
          <div className="gs-top">
            <PanelBoundary heading={copy.h.timeline}>
              <Panel heading={copy.h.timeline}>
                <Scrubber
                  cursor={state.cursor}
                  hasPrevious={data.index.previousEventT(state.cursor) !== null}
                  sliderRef={slider}
                />
                {state.maxVisited > state.cursor ? (
                  <button
                    type="button"
                    onClick={() => {
                      dispatch({ type: 'cursorSet', t: state.maxVisited });
                      slider.current?.focus();
                    }}
                  >
                    <PlayerTimeText
                      template={copy.returnTo}
                      time={wallClock(state.maxVisited)}
                    />
                  </button>
                ) : null}
              </Panel>
            </PanelBoundary>
            <PanelBoundary heading={copy.h.events}>
              <Panel heading={copy.h.events}>
                <EventList events={data.index.eventsUpTo(state.cursor)} />
              </Panel>
            </PanelBoundary>
          </div>
          <div className="gs-col gs-col-a">
            <PanelBoundary heading={copy.h.signals}>
              <Panel heading={copy.h.signals}>
                {CHART_CODES.map((code) => (
                  <SignalChart
                    key={code}
                    code={code}
                    cursor={state.cursor}
                    index={data.index}
                  />
                ))}
              </Panel>
            </PanelBoundary>
            <PanelBoundary heading={copy.h.trend}>
              <Panel heading={copy.h.trend}>
                {TREND_CODES.map((code) => (
                  <TrendChart key={code} code={code} index={data.index} />
                ))}
              </Panel>
            </PanelBoundary>
          </div>
          <div className="gs-col gs-col-b">
            <PanelBoundary heading={copy.h.wireTap}>
              <Panel heading={copy.h.wireTap}>
                <WireTapPanel
                  cursor={state.cursor}
                  index={data.index}
                  worker={data.worker}
                />
              </Panel>
            </PanelBoundary>
            <PanelBoundary heading={copy.h.alarmLog}>
              <Panel heading={copy.h.alarmLog}>
                <AlarmLog cursor={state.cursor} index={data.index} />
              </Panel>
            </PanelBoundary>
            <PanelBoundary heading={copy.h.status}>
              <Panel heading={copy.h.status}>
                <StatusPanel cursor={state.cursor} index={data.index} />
              </Panel>
            </PanelBoundary>
            <PanelBoundary heading={copy.h.notes}>
              <Panel heading={copy.h.notes}>
                <NotesPanel cursor={state.cursor} index={data.index} />
              </Panel>
            </PanelBoundary>
          </div>
          <div className="gs-col gs-col-c">
            <PanelBoundary heading={copy.h.witnesses}>
              <Panel heading={copy.h.witnesses}>
                <WitnessPanel selected={state.selectedWitness} ask={ask} />
              </Panel>
            </PanelBoundary>
            <PanelBoundary heading={copy.h.testimony}>
              <Panel heading={copy.h.testimony}>
                <TestimonyView state={state} />
              </Panel>
            </PanelBoundary>
            <PanelBoundary heading={copy.h.board}>
              <Panel heading={copy.h.board} headingRef={boardHeading}>
                <EvidenceBoard
                  pins={pins}
                  hiddenCount={hidden}
                  cursor={state.cursor}
                  headingRef={boardHeading}
                />
              </Panel>
            </PanelBoundary>
            <PanelBoundary heading={copy.h.accuse}>
              <Panel heading={copy.h.accuse}>
                <AccusationPanel
                  selected={state.selectedHypothesis}
                  pins={pins}
                  resultSeq={state.current?.seq ?? null}
                  verdictHeadingRef={verdictHeading}
                />
              </Panel>
            </PanelBoundary>
            <PanelBoundary heading={copy.h.verdict}>
              <Panel
                heading={copy.h.verdict}
                headingExtra={<SimulatedLabel />}
                headingRef={verdictHeading}
              >
                <VerdictPanel state={state} pins={pins} />
              </Panel>
            </PanelBoundary>
            <PanelBoundary heading={copy.h.coroner}>
              <Panel
                heading={copy.h.coroner}
                headingExtra={<SimulatedLabel />}
                headingRef={coronerHeading}
              >
                <CoronerView state={state} headingRef={coronerHeading} />
              </Panel>
            </PanelBoundary>
          </div>
        </main>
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
