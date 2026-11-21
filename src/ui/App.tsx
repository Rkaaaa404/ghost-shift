import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { AppDeps } from './app-deps';
import { LoadingScreen } from './screens/LoadingScreen';
import { useReducedMotion } from './a11y/use-reduced-motion';
import { ColdOpenScene } from './panels/SceneSlot';
import { ColdOpen } from './screens/ColdOpen';
import { InvestigationLayer } from './screens/InvestigationLayer';
import { CaseDataContext, DispatchContext } from './state/context';
import { useQuestions } from './narration/use-questions';
import { reducer } from './state/reducer';
import { createInitialState, phaseOf } from './state/state';
import { tokensToCss } from './theme/tokens';

/**
 * The application: one reducer, a derived phase, and the providers. The case
 * starts loading at mount, so it is usually ready by the time the cold open is
 * dismissed (2.1, 3.3).
 */
export function App({ deps }: { deps: AppDeps }): React.JSX.Element {
  const [state, dispatch] = useReducer(reducer, deps, (d) =>
    createInitialState({ seanceOffline: d.preferences.read() ?? false }),
  );
  const [attempt, setAttempt] = useState(0);
  const ask = useQuestions(state, dispatch, deps.fetch);
  const stored = useRef(state.seanceOffline);

  // Every toggle is stored at once (12.3); the initial value is not written back.
  useEffect(() => {
    if (stored.current === state.seanceOffline) return;
    stored.current = state.seanceOffline;
    deps.preferences.write(state.seanceOffline);
  }, [deps, state.seanceOffline]);

  useEffect(() => {
    let cancelled = false;
    deps.loadCase().then(
      (data) => {
        if (!cancelled) dispatch({ type: 'loadSucceeded', data });
      },
      () => {
        if (!cancelled) dispatch({ type: 'loadFailed' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [deps, attempt]);

  const onOpen = useCallback(() => dispatch({ type: 'coldOpenDismissed' }), []);
  const onRetry = useCallback(() => {
    dispatch({ type: 'retryRequested' });
    setAttempt((n) => n + 1);
  }, []);

  const reducedMotion = useReducedMotion();
  const phase = phaseOf(state);
  const load = state.load;

  return (
    <DispatchContext.Provider value={dispatch}>
      <style>{tokensToCss()}</style>
      {phase === 'cold-open' ? (
        <ColdOpen
          onOpen={onOpen}
          scene={
            <ColdOpenScene
              data={state.load.status === 'ready' ? state.load.data : null}
              reducedMotion={reducedMotion}
              loader={deps.sceneLoader}
            />
          }
        />
      ) : null}
      {phase === 'loading' || phase === 'load-error' ? (
        <LoadingScreen
          status={phase === 'loading' ? 'loading' : 'error'}
          onRetry={onRetry}
        />
      ) : null}
      {phase === 'investigation' && load.status === 'ready' ? (
        <CaseDataContext.Provider value={load.data}>
          <InvestigationLayer
            state={state}
            data={load.data}
            ask={ask}
            sceneLoader={deps.sceneLoader}
          />
        </CaseDataContext.Provider>
      ) : null}
    </DispatchContext.Provider>
  );
}
