import { useFrame, useThree } from '@react-three/fiber';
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
import type { LatestModel } from './latest';
import { makeRenderTarget } from './materials/upscale';
import {
  applyFrame,
  buildSceneResources,
  disposeAll,
  resizeResources,
} from './resources';

export interface CanvasContentProps {
  /** Newest params from `Scene`; the r3f tree never re-renders on a Model change (S11). */
  latest: MutableRefObject<LatestModel>;
  /** Tab visible and scene on screen (`useVisible`). */
  visible: boolean;
  onFail: (reason: FailReason) => void;
}

/** Inside `<Canvas>`: resources, the priority-1 frame callback, resize and frame-loop control. */
export function CanvasContent({
  latest,
  visible,
  onFail,
}: CanvasContentProps): JSX.Element {
  const [res] = useState(() => buildSceneResources(makeRenderTarget));
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const setFrameloop = useThree((s) => s.setFrameloop);

  const animator = useRef<AnimatorState>(createAnimator());
  const appliedSeq = useRef<number | null>(null);
  const busyRef = useRef(false);
  const visibleRef = useRef(visible);
  const failedRef = useRef(false);
  const wake = useRef<{ at: number; timer: ReturnType<typeof setTimeout> } | null>(
    null,
  );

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
        animator.current = onModel(animator.current, cur.params, cur.cursor, now);
        appliedSeq.current = cur.seq;
      }
      const step = stepAnimator(animator.current, cur.params, now);
      animator.current = step.state;
      applyFrame(res, step.frame, state.camera as PerspectiveCamera);

      state.gl.setRenderTarget(res.target);
      state.gl.render(state.scene, state.camera);
      state.gl.setRenderTarget(null);
      state.gl.render(res.post.scene, res.post.camera);

      busyRef.current = step.frame.busy;
      const next = frameloopFor({
        visible: visibleRef.current,
        animating: cur.params.animating,
        busy: step.frame.busy,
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

  return <primitive object={res.root} />;
}
