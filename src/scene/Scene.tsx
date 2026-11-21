import { Canvas } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import { CanvasContent } from './CanvasContent';
import { useVisible } from './health/use-visible';
import { makeLatest, type LatestModel } from './latest';
import type { SceneProps } from './model';
import './scene.css';

/**
 * The scene: a low-resolution PSX render of Line 3 driven only by the Model.
 * Model updates write into a ref and invalidate one frame; the r3f tree does not re-render (S11).
 */
export function Scene({ model }: SceneProps): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const [latest] = useState<{ current: LatestModel }>(() => ({
    current: makeLatest(model, 0),
  }));
  const invalidateRef = useRef<(() => void) | null>(null);
  const visible = useVisible(rootRef);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    latest.current = makeLatest(model, latest.current.seq + 1);
    invalidateRef.current?.();
  }, [model, latest]);

  const onFail = useCallback(() => {
    setFailed(true);
  }, []);

  if (failed) return <></>;

  return (
    <div ref={rootRef} className="gs-scene">
      <div className="gs-scene-canvas" aria-hidden="true">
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
            onFail={onFail}
          />
        </Canvas>
      </div>
    </div>
  );
}
