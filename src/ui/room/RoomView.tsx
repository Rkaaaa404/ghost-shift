import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useReducedMotion } from '../a11y/use-reduced-motion';
import { useAlarmLevel } from '../audio/use-alarm-level';
import { ShellContext } from '../components/ShellControls';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import type { Ask } from '../narration/use-questions';
import { GuideContext } from '../onboarding/GuideContext';
import { GuideTag } from '../onboarding/GuideTag';
import { DEFAULT_SCENE_LOADER, SceneSlot } from '../panels/SceneSlot';
import type { SceneLoader } from '../panels/SceneSlot';
import { deriveSceneViewModel } from '../scene-model';
import { checkedWitnesses } from '../state/selectors';
import type { UiState } from '../state/state';
import { Backdrop } from './Backdrop';
import { useRoomAsk } from './use-room-ask';

interface RoomViewProps {
  state: UiState;
  data: CaseData;
  ask: Ask;
  /** Test-only scene loader; production code leaves it unset. */
  sceneLoader?: SceneLoader;
  /** True while a Guide_Step runs; with motion not reduced the room is dimmed behind it (Should 32.2). */
  guided?: boolean;
  /** Called first on every room ask, so the room can note that the ask, not the player, opens the Notebook (D17). */
  onRoomAsk?: () => void;
}

type SceneStatus = 'trying' | 'unavailable';

/**
 * The Room_View (Requirement 2, 4): the main landmark named "Line 3". It shows
 * the 3D scene while one can attach and the 2D Backdrop otherwise, and moves
 * focus onto the selected Hotspot when the scene falls back while focus was in
 * it (4.8, D9). A Room_Witness_Control or Hotspot runs the room ask of D24:
 * select, open the Witnesses page, and send one Question only when the witness
 * has not already answered it at this Cursor.
 */
export function RoomView({
  state,
  data,
  ask,
  sceneLoader = DEFAULT_SCENE_LOADER,
  guided = false,
  onRoomAsk,
}: RoomViewProps): React.JSX.Element {
  const headingId = useId();
  const guideTargets = useContext(GuideContext);
  const { view3d } = useContext(ShellContext);
  const reducedMotion = useReducedMotion();
  const [sceneStatus, setSceneStatus] = useState<SceneStatus>(() =>
    sceneLoader === undefined ? 'unavailable' : 'trying',
  );
  // With the "3D view" switch off no scene is mounted, so none is loaded (Should 29.3).
  const showScene = view3d && sceneStatus === 'trying';
  const slotRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);

  // Witnesses with a reply at or before the Cursor (Witness_Markers, D5).
  const checked = useMemo(
    () => checkedWitnesses(state),
    [state.testimony, state.cursor],
  );
  const activeWitness = state.witnessPanel.open ? state.selectedWitness : null;
  const model = useMemo(
    () =>
      deriveSceneViewModel(data.ledger, state.cursor, {
        phase: 'investigation',
        reducedMotion,
        selectedWitness: activeWitness,
        checkedWitnesses: checked,
      }),
    [data.ledger, state.cursor, activeWitness, reducedMotion, checked],
  );
  // Only a scene that could attach gets the model (16.7).
  const sceneModel = sceneLoader === undefined || !view3d ? undefined : model;
  // The Backdrop shows the selected witness, the two lamps and the markers (Should 29.2).
  const { lightsOn, beaconOn } = model;
  const backdropModel = useMemo(
    () => ({
      selectedWitness: activeWitness,
      tabStopWitness: state.selectedWitness,
      lightsOn,
      beaconOn,
      checked,
    }),
    [activeWitness, state.selectedWitness, lightsOn, beaconOn, checked],
  );

  // Same handler for the scene's Witness_List and the Hotspots (2.2, D24). It moves no focus.
  const onSelectWitness = useRoomAsk(state, ask, onRoomAsk);

  const onUnavailable = useCallback(() => {
    // Synchronous, before the scene moves focus (D9).
    restoreFocus.current =
      slotRef.current?.contains(document.activeElement) ?? false;
    setSceneStatus('unavailable');
  }, []);

  // Walk_Mode is session-only state (night-atmosphere D8). It ends when the scene goes away.
  const [walk, setWalk] = useState(false);
  useEffect(() => {
    if (!showScene) setWalk(false);
  }, [showScene]);
  const toggleWalk = useCallback(() => {
    setWalk((on) => !on);
  }, []);
  const exitWalk = useCallback(() => {
    setWalk(false);
  }, []);
  const walkHintId = useId();

  // The ghost level counts wrong accusations for the flicker and the klaxon (night-atmosphere D10).
  const alarmLevel = useAlarmLevel(state);

  const selected = state.selectedWitness;
  useLayoutEffect(() => {
    if (sceneStatus !== 'unavailable' || !restoreFocus.current) return;
    restoreFocus.current = false;
    backdropRef.current
      ?.querySelector<HTMLElement>(`[data-gs-witness="${selected}"]`)
      ?.focus();
    // Only when the status changes.
  }, [sceneStatus]);

  return (
    <main
      aria-labelledby={headingId}
      className={
        guided && !reducedMotion ? 'gs-room-view gs-guide-dim' : 'gs-room-view'
      }
      data-guide-target={
        showScene && guideTargets.has('room-witness')
          ? 'room-witness'
          : undefined
      }
    >
      <h2 id={headingId} className="gs-visually-hidden">
        {copy.room.title}
      </h2>
      <GuideTag target="room-witness" />
      {showScene ? (
        <>
          <div ref={slotRef} className="gs-room-slot">
            <SceneSlot
              model={sceneModel}
              onSelectWitness={onSelectWitness}
              loader={sceneLoader}
              onUnavailable={onUnavailable}
              walk={walk}
              onWalkExit={exitWalk}
              alarmLevel={alarmLevel}
            />
          </div>
          <button
            type="button"
            className="gs-walk-toggle"
            aria-pressed={walk}
            aria-describedby={walkHintId}
            data-walk-toggle="true"
            onClick={toggleWalk}
          >
            {copy.walk.toggle}
          </button>
          <span id={walkHintId} className="gs-visually-hidden">
            {copy.walk.hint}
          </span>
        </>
      ) : (
        <div ref={backdropRef} className="gs-room-slot">
          <Backdrop model={backdropModel} onSelectWitness={onSelectWitness} />
        </div>
      )}
      <div className="gs-vhs" aria-hidden="true">
        <div className="gs-vhs-scan" />
        <div className="gs-vhs-vignette" />
        <div className="gs-vhs-rec">
          <span className="gs-vhs-dot" />
          {copy.vhs.rec}
          <span>{model.clock}</span>
        </div>
      </div>
    </main>
  );
}
