import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ComponentType, ReactNode } from 'react';
import { INITIAL_CURSOR } from '../constants';
import type { CaseData } from '../data/load-case';
import { deriveSceneViewModel } from '../scene-model';
import type { AlarmLevel, SceneProps, SceneViewModel } from '../scene-model';

/** Loads the scene module; the module exports a named `Scene` component (U6). */
export type SceneLoader = () => Promise<unknown>;

// The production loader: the scene module if `src/scene/index.tsx` exists, and
// nothing otherwise. Vite compiles the glob to a lazy dynamic import, so the
// scene is a separate chunk and no UI file names it statically.
// Path is relative to this file (src/ui/panels/), so two levels up reach src/.
const sceneModules = import.meta.glob('../../scene/index.tsx');
const sceneEntry = Object.values(sceneModules)[0];

export const DEFAULT_SCENE_LOADER: SceneLoader | undefined = sceneEntry;

/** True when a WebGL 2 context can be created. WebGL 1 does not count. */
function hasWebgl2(): boolean {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

function pickScene(module: unknown): ComponentType<SceneProps> {
  const scene = (module as { Scene?: unknown } | null)?.Scene;
  if (typeof scene !== 'function') {
    throw new Error('The scene module has no Scene export.');
  }
  return scene as ComponentType<SceneProps>;
}

/** Renders nothing if the scene fails to load or to render (16.8), and says so once (R11). */
class SceneBoundary extends Component<
  { children: ReactNode; onFail?: () => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(): void {
    this.props.onFail?.();
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

interface SceneSlotProps {
  /** Undefined when the layer has no scene to show. */
  model?: SceneViewModel;
  onSelectWitness: SceneProps['onSelectWitness'];
  /** Test-only. Production code leaves it unset and gets the glob loader. */
  loader?: SceneLoader;
  /**
   * Called at most once per mount when there is no scene to show: no loader, no
   * WebGL 2, no model, a load failure or a render error (R11).
   */
  onUnavailable?: () => void;
  /** Shown while the scene chunk loads (4.2). Defaults to nothing. */
  placeholder?: ReactNode;
  /** Walk_Mode is on (night-atmosphere 1.3). */
  walk?: boolean;
  /** Called when the scene asks Walk_Mode to end. */
  onWalkExit?: () => void;
  /** The ghost level for the scene's flicker (night-atmosphere 7.3). Missing means 0. */
  alarmLevel?: AlarmLevel;
}

/**
 * The place where the optional 3D scene attaches (requirement 16). It renders
 * nothing unless a scene module exists and WebGL 2 is available, so the 2D
 * layer never depends on it.
 */
export function SceneSlot({
  model,
  onSelectWitness,
  loader = DEFAULT_SCENE_LOADER,
  onUnavailable,
  placeholder = null,
  walk,
  onWalkExit,
  alarmLevel,
}: SceneSlotProps): React.JSX.Element | null {
  const [webgl2] = useState(() => (loader === undefined ? false : hasWebgl2()));
  const Scene = useMemo(
    () =>
      loader === undefined
        ? null
        : lazy(() => loader().then((m) => ({ default: pickScene(m) }))),
    [loader],
  );
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;
  const reported = useRef(false);
  const report = useCallback(() => {
    if (reported.current) return;
    reported.current = true;
    onUnavailableRef.current?.();
  }, []);
  const unavailable = Scene === null || !webgl2 || model === undefined;
  useEffect(() => {
    if (unavailable) report();
  }, [unavailable, report]);
  if (Scene === null || !webgl2 || model === undefined) return null;
  return (
    <div className="gs-scene">
      <SceneBoundary onFail={report}>
        <Suspense fallback={placeholder}>
          <Scene
            model={model}
            onSelectWitness={onSelectWitness}
            onUnavailable={report}
            walk={walk}
            onWalkExit={onWalkExit}
            alarmLevel={alarmLevel}
          />
        </Suspense>
      </SceneBoundary>
    </div>
  );
}

/**
 * The scene on the cold open. It shows only if the case was already loaded the
 * first time the screen rendered: the first value is kept, so a late load
 * never makes the scene appear (3.8, 16.7). The scene has no selectable part
 * in this phase, so the callback does nothing.
 */
export function ColdOpenScene({
  data,
  reducedMotion,
  loader = DEFAULT_SCENE_LOADER,
  cursor = INITIAL_CURSOR,
}: {
  data: CaseData | null;
  reducedMotion: boolean;
  loader?: SceneLoader;
  /** Where the scene looks; a replay of the cold open passes the player's cursor if it is earlier. */
  cursor?: number;
}): React.JSX.Element | null {
  const [first] = useState(data);
  const model = useMemo(
    () =>
      loader === undefined || first === null
        ? undefined
        : deriveSceneViewModel(first.ledger, cursor, {
            phase: 'cold-open',
            reducedMotion,
            selectedWitness: null,
          }),
    [loader, first, reducedMotion, cursor],
  );
  const noop = useCallback(() => undefined, []);
  return <SceneSlot model={model} onSelectWitness={noop} loader={loader} />;
}
