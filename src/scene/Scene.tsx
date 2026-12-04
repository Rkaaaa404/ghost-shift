import { Canvas } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import { CanvasContent } from './CanvasContent';
import { devLog } from './health/dev-log';
import type { FailReason } from './health/fail-reason';
import { moveFocusToWitnessPanel } from './health/focus-fallback';
import { disableForSession, isSessionDisabled } from './health/session';
import { useVisible } from './health/use-visible';
import { probeWebGL2 } from './health/webgl2';
import { makeLatest, type LatestModel } from './latest';
import type { SceneProps, Witness } from './model';
import { outlineTarget, selectTarget } from './picking';
import { SceneBoundary } from './SceneBoundary';
import { WalkPrompt } from './walk/WalkPrompt';
import { useWalkInput, type WalkInputState } from './walk/use-walk-input';
import { WitnessList } from './WitnessList';
import './scene.css';

/**
 * The scene: a low-resolution PSX render of Line 3 driven only by the Model.
 * Model updates write into a ref and invalidate one frame; the r3f tree does not re-render (S11).
 */
export function Scene({
  model,
  onSelectWitness,
  onUnavailable,
  walk = false,
  onWalkExit,
  alarmLevel = 0,
}: SceneProps): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const [latest] = useState<{ current: LatestModel }>(() => ({
    current: makeLatest(model, 0, alarmLevel),
  }));
  const interaction = useRef<{ outline: Witness | null }>({ outline: null });
  const invalidateRef = useRef<(() => void) | null>(null);
  const visible = useVisible(rootRef);
  const [failed, setFailed] = useState(false);
  const unmounting = useRef(false);
  const failedOnce = useRef(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef(model);
  modelRef.current = model;
  // The callback is kept in a ref and called at most once per mount (R11).
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;
  const reported = useRef(false);
  const report = useCallback(() => {
    if (reported.current) return;
    reported.current = true;
    onUnavailableRef.current?.();
  }, []);
  // Checked once per mount: the answer is cached, and a mid-life change would remount the canvas.
  const [canRender] = useState(() => {
    if (isSessionDisabled()) return false;
    if (!probeWebGL2()) {
      disableForSession();
      return false;
    }
    return true;
  });
  const [focused, setFocused] = useState<Witness | null>(null);
  const [hovered, setHovered] = useState<Witness | null>(null);
  // Walk_Mode (night-atmosphere D1, D2): the input hook writes walkRef; the frame callback
  // writes the witness within reach. nearestRef is what E reads; nearest drives the prompt.
  const walkRef = useRef<WalkInputState>({
    active: false,
    held: new Set<string>(),
    look: { yaw: 0, pitch: 0 },
  });
  const nearestRef = useRef<Witness | null>(null);
  const [nearest, setNearest] = useState<Witness | null>(null);
  const onNearest = useCallback((witness: Witness | null) => {
    nearestRef.current = witness;
    setNearest(witness);
  }, []);
  useWalkInput({
    rootRef,
    walkRef,
    nearestRef,
    active: walk,
    selectWitness: (witness) => selectTarget(latest.current.params, witness),
    onSelectWitness,
    onWalkExit: () => onWalkExit?.(),
    invalidate: () => invalidateRef.current?.(),
  });

  // Without WebGL 2 (or after an earlier failure this session) the scene never draws.
  useEffect(() => {
    if (!canRender) report();
  }, [canRender, report]);

  useEffect(() => {
    latest.current = makeLatest(model, latest.current.seq + 1, alarmLevel);
    invalidateRef.current?.();
  }, [model, latest, alarmLevel]);

  // Focus and hover changes redraw one demand frame (7.4).
  const investigation = model.phase === 'investigation';
  useEffect(() => {
    interaction.current.outline = investigation
      ? outlineTarget(focused, hovered)
      : null;
    invalidateRef.current?.();
  }, [focused, hovered, investigation]);
  // Proxies unmount in the cold open without a pointer-out event.
  useEffect(() => {
    if (!investigation) setHovered(null);
  }, [investigation]);
  // Opening or closing the witness sheet resizes the canvas; clear any stale hover.
  useEffect(() => {
    setHovered(null);
  }, [model.selectedWitness]);
  // Walk_Mode turns the pointer off (D4): clear any hover, then redraw once so the camera changes.
  useEffect(() => {
    if (walk) setHovered(null);
    invalidateRef.current?.();
  }, [walk]);

  // Set first on unmount so r3f's own context release is not read as a failure.
  useEffect(
    () => () => {
      unmounting.current = true;
    },
    [],
  );

  const failOnce = useCallback(
    (reason: FailReason) => {
      if (failedOnce.current || unmounting.current) return;
      failedOnce.current = true;
      disableForSession();
      // Before focus moves, so the room can see where focus was (R11).
      report();
      const toolbar = toolbarRef.current;
      if (toolbar !== null && toolbar.contains(document.activeElement)) {
        moveFocusToWitnessPanel(modelRef.current.selectedWitness);
      }
      setFailed(true);
      devLog(reason);
    },
    [report],
  );

  if (!canRender || failed) return <></>;

  const nearestName =
    walk && nearest !== null
      ? (model.witnesses.find((w) => w.witness === nearest)?.name ?? null)
      : null;

  return (
    <div ref={rootRef} className="gs-scene">
      <div
        className="gs-scene-canvas"
        aria-hidden="true"
        onMouseDown={(e) => {
          // A canvas click must not blur the focused element (15.4).
          e.preventDefault();
        }}
        onPointerLeave={() => {
          setHovered(null);
        }}
      >
        <SceneBoundary onFail={failOnce}>
          <Canvas
            flat
            dpr={[1, 2]}
            frameloop="demand"
            gl={{
              antialias: false,
              alpha: false,
              stencil: false,
              powerPreference: 'default',
              failIfMajorPerformanceCaveat: true,
            }}
            onCreated={(state) => {
              invalidateRef.current = state.invalidate;
            }}
          >
            <CanvasContent
              latest={latest}
              visible={visible}
              onFail={failOnce}
              unmounting={unmounting}
              interaction={interaction}
              proxiesActive={investigation && !walk}
              onSelectWitness={onSelectWitness}
              onHover={setHovered}
              walkRef={walkRef}
              onNearest={onNearest}
            />
          </Canvas>
        </SceneBoundary>
      </div>
      <WitnessList
        model={model}
        hovered={hovered}
        onSelectWitness={onSelectWitness}
        onFocusChange={setFocused}
        toolbarRef={toolbarRef}
        walking={walk}
      />
      <WalkPrompt name={nearestName} />
    </div>
  );
}
