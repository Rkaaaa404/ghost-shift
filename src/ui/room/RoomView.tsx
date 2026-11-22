import {
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useReducedMotion } from '../a11y/use-reduced-motion';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import type { Ask } from '../narration/use-questions';
import { GuideContext } from '../onboarding/GuideContext';
import { GuideTag } from '../onboarding/GuideTag';
import { DEFAULT_SCENE_LOADER, SceneSlot } from '../panels/SceneSlot';
import type { SceneLoader } from '../panels/SceneSlot';
import { deriveSceneViewModel } from '../scene-model';
import type { UiState } from '../state/state';
import { Backdrop } from './Backdrop';
import { useRoomAsk } from './use-room-ask';

interface RoomViewProps {
  state: UiState;
  data: CaseData;
  ask: Ask;
  /** Test-only scene loader; production code leaves it unset. */
  sceneLoader?: SceneLoader;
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
  onRoomAsk,
}: RoomViewProps): React.JSX.Element {
  const headingId = useId();
  const guideTargets = useContext(GuideContext);
  const reducedMotion = useReducedMotion();
  const [sceneStatus, setSceneStatus] = useState<SceneStatus>(() =>
    sceneLoader === undefined ? 'unavailable' : 'trying',
  );
  const slotRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);

  // The model is derived only while a scene could attach (16.7).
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
  // The Backdrop shows only the selected witness, so it needs no more than this.
  const backdropModel = useMemo(
    () => ({ selectedWitness: state.selectedWitness }),
    [state.selectedWitness],
  );

  // Same handler for the scene's Witness_List and the Hotspots (2.2, D24). It moves no focus.
  const onSelectWitness = useRoomAsk(state, ask, onRoomAsk);

  const onUnavailable = useCallback(() => {
    // Synchronous, before the scene moves focus (D9).
    restoreFocus.current =
      slotRef.current?.contains(document.activeElement) ?? false;
    setSceneStatus('unavailable');
  }, []);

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
      className="gs-room-view"
      data-guide-target={
        sceneStatus === 'trying' && guideTargets.has('room-witness')
          ? 'room-witness'
          : undefined
      }
    >
      <h2 id={headingId} className="gs-visually-hidden">
        {copy.room.title}
      </h2>
      <GuideTag target="room-witness" />
      {sceneStatus === 'trying' ? (
        <div ref={slotRef} className="gs-room-slot">
          <SceneSlot
            model={sceneModel}
            onSelectWitness={onSelectWitness}
            loader={sceneLoader}
            onUnavailable={onUnavailable}
            placeholder={
              <Backdrop
                model={backdropModel}
                onSelectWitness={onSelectWitness}
                showHotspots={false}
              />
            }
          />
        </div>
      ) : (
        <div ref={backdropRef} className="gs-room-slot">
          <Backdrop model={backdropModel} onSelectWitness={onSelectWitness} />
        </div>
      )}
    </main>
  );
}
