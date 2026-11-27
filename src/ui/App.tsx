import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import type { AppDeps } from './app-deps';
import { LoadingScreen } from './screens/LoadingScreen';
import {
  ReduceEffectsContext,
  useReducedMotion,
} from './a11y/use-reduced-motion';
import { createAudioEngine } from './audio/audio-engine';
import {
  ReduceEffectsSwitch,
  ShellContext,
  SoundControl,
} from './components/ShellControls';
import type { ShellSettings } from './components/ShellControls';
import { INITIAL_CURSOR } from './constants';
import { ColdOpenScene } from './panels/SceneSlot';
import { ColdOpen } from './screens/ColdOpen';
import { RoomScreen } from './room/RoomScreen';
import { browserTicker } from './room/ticker';
import { CaseDataContext, DispatchContext } from './state/context';
import { useQuestions } from './narration/use-questions';
import { reducer } from './state/reducer';
import { createOnboardingStore } from './storage';
import { createInitialState, phaseOf } from './state/state';
import { tokensToCss } from './theme/tokens';

/**
 * The application: one reducer, a derived phase, and the providers. The case
 * starts loading at mount, so it is usually ready by the time the cold open is
 * dismissed (2.1, 3.3).
 */
export function App({ deps }: { deps: AppDeps }): React.JSX.Element {
  // Without an injected store the progress lives in memory, so tests never share it.
  const onboarding = useMemo(
    () => deps.onboarding ?? createOnboardingStore(),
    [deps],
  );
  const [state, dispatch] = useReducer(reducer, deps, (d) =>
    createInitialState({
      seanceOffline: d.preferences.read() ?? false,
      guideProgress: onboarding.read(),
      notebookPage: d.notebookPage?.read() ?? 'machines',
      underTheHood: d.underTheHood?.read() ?? false,
    }),
  );
  const [attempt, setAttempt] = useState(0);
  const ask = useQuestions(state, dispatch, deps.fetch);
  const ticker = useMemo(() => deps.ticker ?? browserTicker(), [deps]);
  const stored = useRef(state.seanceOffline);

  // Shell settings (Should 23). They are not part of the case state.
  const audio = useMemo(() => deps.audio ?? createAudioEngine(null), [deps]);
  const [soundOn, setSoundOn] = useState(false);
  const [reduceEffects, setReduceEffects] = useState(
    () => deps.reduceEffects?.read() ?? false,
  );
  const storedEffects = useRef(reduceEffects);
  const [view3d, setView3d] = useState(() => deps.view3d?.read() ?? true);
  const storedView3d = useRef(view3d);
  const storedProgress = useRef(state.guideProgress);
  const [replaying, setReplaying] = useState(false);
  /** True once a replay of the cold open has ended, so the room returns focus to the Menu button. */
  const [returnedFromReplay, setReturnedFromReplay] = useState(false);

  // Every toggle is stored at once (12.3); the initial value is not written back.
  useEffect(() => {
    if (stored.current === state.seanceOffline) return;
    stored.current = state.seanceOffline;
    deps.preferences.write(state.seanceOffline);
  }, [deps, state.seanceOffline]);

  // Guide_Progress is written when it changes (16.8); the initial value is not written back.
  useEffect(() => {
    if (storedProgress.current === state.guideProgress) return;
    storedProgress.current = state.guideProgress;
    onboarding.write(state.guideProgress);
  }, [onboarding, state.guideProgress]);

  useEffect(() => {
    if (storedEffects.current === reduceEffects) return;
    storedEffects.current = reduceEffects;
    deps.reduceEffects?.write(reduceEffects);
  }, [deps, reduceEffects]);

  useEffect(() => {
    if (storedView3d.current === view3d) return;
    storedView3d.current = view3d;
    deps.view3d?.write(view3d);
  }, [deps, view3d]);

  // The last Page and the Under the hood flag are stored when they change (Should 31.3); the initial values are not written back.
  const storedPage = useRef(state.notebook.page);
  const storedHood = useRef(state.notebook.underTheHood);
  useEffect(() => {
    if (storedPage.current === state.notebook.page) return;
    storedPage.current = state.notebook.page;
    deps.notebookPage?.write(state.notebook.page);
  }, [deps, state.notebook.page]);
  useEffect(() => {
    if (storedHood.current === state.notebook.underTheHood) return;
    storedHood.current = state.notebook.underTheHood;
    deps.underTheHood?.write(state.notebook.underTheHood);
  }, [deps, state.notebook.underTheHood]);
  const storedSheetHood = useRef(state.witnessPanel.underTheHood);
  useEffect(() => {
    if (storedSheetHood.current === state.witnessPanel.underTheHood) return;
    storedSheetHood.current = state.witnessPanel.underTheHood;
    deps.underTheHood?.write(state.witnessPanel.underTheHood);
  }, [deps, state.witnessPanel.underTheHood]);

  // The style sheet mirrors its reduced-motion media query on this attribute (Should 23.3).
  useEffect(() => {
    const root = document.documentElement;
    if (reduceEffects) root.dataset['effects'] = 'reduced';
    else delete root.dataset['effects'];
    return () => {
      delete root.dataset['effects'];
    };
  }, [reduceEffects]);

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

  const onOpen = useCallback(() => {
    dispatch({ type: 'coldOpenDismissed' });
    if (replaying) {
      setReplaying(false);
      setReturnedFromReplay(true);
    }
  }, [replaying]);
  const onRetry = useCallback(() => {
    dispatch({ type: 'retryRequested' });
    setAttempt((n) => n + 1);
  }, []);

  const osReducedMotion = useReducedMotion();
  const reducedMotion = osReducedMotion || reduceEffects;
  const phase = phaseOf(state);
  const load = state.load;
  const showColdOpen =
    phase === 'cold-open' || (phase === 'investigation' && replaying);

  const settings = useMemo<ShellSettings>(
    () => ({
      soundAvailable: audio.available,
      soundOn,
      toggleSound: () => {
        // This runs inside the click, so the audio context starts on a user gesture.
        const next = !soundOn;
        audio.setEnabled(next);
        setSoundOn(audio.enabled);
        if (next && showColdOpen) audio.klaxon();
      },
      reduceEffects,
      toggleReduceEffects: () => setReduceEffects((on) => !on),
      view3d,
      toggleView3d: () => setView3d((on) => !on),
      replayColdOpen: () => {
        setReturnedFromReplay(false);
        setReplaying(true);
        audio.klaxon();
      },
      cue: () => audio.cue(),
      tape: (playing) => audio.tape(playing && !reduceEffects),
    }),
    [audio, soundOn, reduceEffects, view3d, showColdOpen],
  );

  return (
    <ReduceEffectsContext.Provider value={reduceEffects}>
      <ShellContext.Provider value={settings}>
        <DispatchContext.Provider value={dispatch}>
          <style>{tokensToCss()}</style>
          {showColdOpen ? (
            <ColdOpen
              onOpen={onOpen}
              scene={
                <ColdOpenScene
                  data={state.load.status === 'ready' ? state.load.data : null}
                  reducedMotion={reducedMotion}
                  loader={deps.sceneLoader}
                  cursor={Math.min(INITIAL_CURSOR, state.cursor)}
                />
              }
              controls={
                <>
                  <SoundControl /> <ReduceEffectsSwitch />
                </>
              }
            />
          ) : null}
          {phase === 'loading' || phase === 'load-error' ? (
            <LoadingScreen
              status={phase === 'loading' ? 'loading' : 'error'}
              onRetry={onRetry}
            />
          ) : null}
          {phase === 'investigation' &&
          load.status === 'ready' &&
          !replaying ? (
            <CaseDataContext.Provider value={load.data}>
              <RoomScreen
                state={state}
                data={load.data}
                ask={ask}
                ticker={ticker}
                sceneLoader={deps.sceneLoader}
                initialFocus={returnedFromReplay ? 'menu' : 'play'}
              />
            </CaseDataContext.Provider>
          ) : null}
        </DispatchContext.Provider>
      </ShellContext.Provider>
    </ReduceEffectsContext.Provider>
  );
}
