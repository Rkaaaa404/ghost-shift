import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import type { JSX, MutableRefObject } from 'react';
import type { PerspectiveCamera } from 'three';
import {
  createAnimator,
  onModel,
  stepAnimator,
  type AnimatorState,
} from './animator';
import { frameloopFor } from './health/frameloop';
import type { FailReason } from './health/fail-reason';
import type { Line3Parts } from './assets/line3';
import { useLine3 } from './assets/use-line3';
import {
  initFps,
  pauseFps,
  stepFps,
  type FpsState,
} from './health/fps-monitor';
import type { LatestModel } from './latest';
import type { Witness } from './model';
import { PART_ORDER } from './witness-parts';
import { selectTarget } from './picking';
import { chromaFor, makeRenderTarget } from './materials/upscale';
import {
  applyFrame,
  buildSceneResources,
  disposeAll,
  resizeResources,
} from './resources';
import { WALK_OBSTACLES } from './walk/collision';
import { intentFromKeys } from './walk/keys';
import { nearestWitness } from './walk/proximity';
import {
  createPlayerMotion,
  stepPose,
  type PlayerPose,
} from './walk/player-motion';
import {
  EYE_HEIGHT,
  REACH,
  ROOM_BOUNDS,
  SPAWN,
  WALK_FOV,
} from './walk/walk-constants';
import type { WalkInputState } from './walk/use-walk-input';

/** The walk pose settles when no axis moves more than this in a frame (metres or radians). */
const WALK_SETTLE = 1e-4;
const WALK_WORLD = { obstacles: WALK_OBSTACLES, bounds: ROOM_BOUNDS };

/** Yaw 0 looks down −z, and the line lies that way from SPAWN. */
function spawnPose(): PlayerPose {
  return {
    x: SPAWN.x,
    z: SPAWN.z,
    yaw: 0,
    pitch: 0,
    motion: createPlayerMotion(EYE_HEIGHT),
  };
}

export interface CanvasContentProps {
  /** Newest params from `Scene`; the r3f tree never re-renders on a Model change (S11). */
  latest: MutableRefObject<LatestModel>;
  /** Tab visible and scene on screen (`useVisible`). */
  visible: boolean;
  onFail: (reason: FailReason) => void;
  /** Set by Scene first thing on unmount: r3f's own context release is not a failure. */
  unmounting: MutableRefObject<boolean>;
  /** Whose outline to draw (focus wins over hover); written by Scene, read each frame. */
  interaction: MutableRefObject<{ outline: Witness | null }>;
  /** Hit proxies are mounted only in the investigation phase (7.8) and not in Walk_Mode (D4). */
  proxiesActive: boolean;
  onSelectWitness: (witness: Witness) => void;
  onHover: (witness: Witness | null) => void;
  /** Walk_Mode input, written by the DOM hook; the frame callback reads it (D1). */
  walkRef: MutableRefObject<WalkInputState>;
  /** The witness within reach while walking; called on change only. */
  onNearest: (witness: Witness | null) => void;
}


/** Inside `<Canvas>`: waits for the shed's GLB, then mounts the scene; nothing is drawn before that. */
export function CanvasContent(props: CanvasContentProps): JSX.Element | null {
  const parts = useLine3(props.onFail);
  return parts === null ? null : <LoadedScene {...props} parts={parts} />;
}

interface LoadedSceneProps extends CanvasContentProps {
  parts: Line3Parts;
}

/** Resources, the priority-1 frame callback, resize and frame-loop control, once the parts are loaded. */
function LoadedScene({
  latest,
  visible,
  onFail,
  unmounting,
  interaction,
  proxiesActive,
  onSelectWitness,
  onHover,
  walkRef,
  onNearest,
  parts,
}: LoadedSceneProps): JSX.Element {
  const [res] = useState(() => buildSceneResources(makeRenderTarget, parts));
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const setFrameloop = useThree((s) => s.setFrameloop);
  const gl = useThree((s) => s.gl);

  const animator = useRef<AnimatorState>(createAnimator());
  const appliedSeq = useRef<number | null>(null);
  const busyRef = useRef(false);
  const visibleRef = useRef(visible);
  const failedRef = useRef(false);
  const fps = useRef<FpsState>(initFps());
  const walkPose = useRef<PlayerPose | null>(null);
  const walkClock = useRef<number | null>(null);
  const nearestSeen = useRef<Witness | null>(null);
  const wake = useRef<{
    at: number;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);

  // Walk_Mode (night-atmosphere D1): runs after applyFrame, so the walk camera is the only
  // writer while walking. Returns true while the player moves or turns.
  const walkFrame = (camera: PerspectiveCamera, now: number): boolean => {
    const walk = walkRef.current;
    if (!walk.active) {
      walkPose.current = null;
      walkClock.current = null;
      if (nearestSeen.current !== null) {
        nearestSeen.current = null;
        onNearest(null);
      }
      return false;
    }
    const prev = walkPose.current ?? spawnPose();
    const dt =
      walkClock.current === null ? 0 : (now - walkClock.current) / 1000;
    walkClock.current = now;
    const intent = intentFromKeys(walk.held);
    const look = walk.look;
    walk.look = { yaw: 0, pitch: 0 };
    const next = stepPose(prev, intent, look, dt, WALK_WORLD);
    walkPose.current = next;
    camera.position.set(next.x, EYE_HEIGHT, next.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(next.pitch, next.yaw, 0);
    if (camera.fov !== WALK_FOV) {
      camera.fov = WALK_FOV;
      camera.updateProjectionMatrix();
    }
    const near = nearestWitness(next, REACH);
    if (near !== nearestSeen.current) {
      nearestSeen.current = near;
      onNearest(near);
    }
    const keysDown =
      intent.forward !== 0 || intent.strafe !== 0 || intent.turn !== 0;
    const turning = look.yaw !== 0 || look.pitch !== 0;
    const settled =
      Math.abs(next.x - prev.x) + Math.abs(next.z - prev.z) < WALK_SETTLE &&
      Math.abs(next.yaw - prev.yaw) < WALK_SETTLE &&
      Math.abs(next.pitch - prev.pitch) < WALK_SETTLE;
    return keysDown || turning || !settled;
  };

  // Fog and clear colour are constant for the scene's lifetime.
  useEffect(() => {
    scene.fog = res.fog;
    scene.background = res.clearColor;
    return () => {
      scene.fog = null;
      scene.background = null;
    };
  }, [scene, res]);

  useFrame((state) => {
    if (failedRef.current) return;
    try {
      const now = performance.now();
      const cur = latest.current;
      if (appliedSeq.current !== cur.seq) {
        animator.current = onModel(
          animator.current,
          cur.params,
          cur.cursor,
          now,
        );
        appliedSeq.current = cur.seq;
      }
      const step = stepAnimator(animator.current, cur.params, now);
      animator.current = step.state;
      applyFrame(
        res,
        step.frame,
        state.camera as PerspectiveCamera,
        interaction.current.outline,
      );

      const walking = walkFrame(state.camera as PerspectiveCamera, now);
      state.gl.setRenderTarget(res.target);
      state.gl.render(state.scene, state.camera);
      state.gl.setRenderTarget(null);
      const chroma = res.post.quad.material.uniforms.uChroma;
      if (chroma !== undefined) chroma.value = chromaFor(cur.params.reducedMotion);
      state.gl.render(res.post.scene, res.post.camera);

      busyRef.current = step.frame.busy;

      // Frame-rate check: only while frames run continuously and the scene is on screen (11.4).
      if (state.frameloop === 'always' && visibleRef.current) {
        const f = stepFps(fps.current, now);
        fps.current = f.state;
        if (f.result === 'too-slow') {
          failedRef.current = true;
          queueMicrotask(() => {
            onFail('too-slow');
          });
        }
      } else {
        fps.current = pauseFps(fps.current);
      }
      const next = frameloopFor({
        visible: visibleRef.current,
        animating: cur.params.animating,
        busy: step.frame.busy,
        walking,
      });
      if (next !== state.frameloop) state.setFrameloop(next);

      // One wake-up for a held transition: a single timer, replaced only when the time changes.
      const at = step.frame.wakeAt;
      if (at === null) {
        if (wake.current) clearTimeout(wake.current.timer);
        wake.current = null;
      } else if (wake.current === null || wake.current.at !== at) {
        if (wake.current) clearTimeout(wake.current.timer);
        wake.current = {
          at,
          timer: setTimeout(
            () => {
              wake.current = null;
              state.invalidate();
            },
            Math.max(0, at - now),
          ),
        };
      }
    } catch {
      failedRef.current = true;
      queueMicrotask(() => {
        onFail('frame-error');
      });
    }
  }, 1);

  // A lost WebGL context gives the scene up for the session (11.2).
  useEffect(() => {
    const el = gl.domElement;
    const onLost = (): void => {
      if (unmounting.current) return;
      failedRef.current = true;
      onFail('context-lost');
    };
    el.addEventListener('webglcontextlost', onLost);
    return () => {
      el.removeEventListener('webglcontextlost', onLost);
    };
  }, [gl, onFail, unmounting]);

  // Resize: the render target and the size uniforms change in place, then one frame.
  useEffect(() => {
    resizeResources(res, size.width, size.height);
    invalidate();
  }, [res, size.width, size.height, invalidate]);

  // Visibility: hidden stops frames; becoming visible renders once.
  useEffect(() => {
    visibleRef.current = visible;
    setFrameloop(
      frameloopFor({
        visible,
        animating: latest.current.params.animating,
        busy: busyRef.current,
      }),
    );
    if (visible) invalidate();
  }, [visible, latest, setFrameloop, invalidate]);

  // Cleanup: pending timer and every GPU resource.
  useEffect(
    () => () => {
      if (wake.current) clearTimeout(wake.current.timer);
      wake.current = null;
      disposeAll(res);
    },
    [res],
  );

  const setCursor = (value: string): void => {
    gl.domElement.style.cursor = value;
  };
  // Leaving the investigation phase or unmounting must not leave a pointer cursor behind.
  useEffect(
    () => () => {
      gl.domElement.style.cursor = '';
    },
    [gl, proxiesActive],
  );

  return (
    <>
      <primitive object={res.root} />
      {proxiesActive &&
        PART_ORDER.map((w) => (
          <primitive
            key={w}
            object={res.proxies[w]}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              const target = selectTarget(latest.current.params, w);
              if (target !== null) onSelectWitness(target);
            }}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              setCursor('pointer');
              onHover(w);
            }}
            onPointerOut={() => {
              setCursor('');
              onHover(null);
            }}
          />
        ))}
    </>
  );
}
