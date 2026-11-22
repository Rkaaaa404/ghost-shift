import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMemo, useReducer } from 'react';
import type { Dispatch, ReactNode } from 'react';
import { vi } from 'vitest';
import type { TestimonyCache } from '../../engine';
import type { EvidenceLedger } from '../../sim';
import { App } from '../App';
import type {
  AppDeps,
  OnboardingStore,
  PageStore,
  PreferenceStore,
} from '../app-deps';
import type { AudioEngine } from '../audio/audio-engine';
import { MAX_PINS } from '../constants';
import { buildLedgerIndex } from '../data/ledger-index';
import type { Ticker } from '../room/ticker';
import type { CaseData } from '../data/load-case';
import {
  CaseDataContext,
  DispatchContext,
  PinStateContext,
} from '../state/context';
import type { Action } from '../state/actions';
import { reducer } from '../state/reducer';
import { visiblePins } from '../state/selectors';
import type { GuideProgress, NotebookPage, UiState } from '../state/state';
import { caseDataFor, readyState } from './arbitraries';
import { committedCache, defaultLedger } from './ledgers';

export interface RenderAppOptions {
  /** Defaults to the memoized default-seed ledger. */
  ledger?: EvidenceLedger;
  /** Defaults to the committed testimony cache; `null` plays without one. */
  cache?: TestimonyCache | null;
  /** Defaults to a fake that rejects, so a test that reaches the network fails loudly. */
  fetch?: typeof fetch;
  preferences?: PreferenceStore;
  /** The Reduce effects preference store (Should 23.3). */
  reduceEffects?: PreferenceStore;
  /** The "3D view" preference store (Should 29.3). */
  view3d?: PreferenceStore;
  /** The last active Notebook Page store (Should 31.3). */
  notebookPage?: PageStore;
  /** The Under the hood flag store (Should 31.3). */
  underTheHood?: PreferenceStore;
  /** Guide_Progress store; defaults to an in-memory one, so tests never share progress. */
  onboarding?: OnboardingStore;
  /** A sound engine over a stubbed AudioContext (Should 23.1). */
  audio?: AudioEngine;
  /** Replaces the injected loader, for example to reject or to never settle. */
  loadCase?: () => Promise<CaseData>;
  /** Test scene module loader; production code never passes one. */
  sceneLoader?: () => Promise<unknown>;
  /** The playback ticker; a test that plays passes a fake one (D3). */
  ticker?: Ticker;
}

export function memoryPreferences(
  initial: boolean | null = null,
): PreferenceStore {
  let value = initial;
  return {
    read: () => value,
    write: (v) => {
      value = v;
    },
  };
}

function caseDataFrom(options: RenderAppOptions): CaseData {
  if (options.ledger === undefined && options.cache === undefined) {
    return caseDataFor();
  }
  const ledger = options.ledger ?? defaultLedger();
  return {
    ledger,
    index: buildLedgerIndex(ledger),
    cache: options.cache === undefined ? committedCache() : options.cache,
  };
}

/** An in-memory last-Page store (Should 31.3). */
export function memoryPage(initial: NotebookPage | null = null): PageStore {
  let value = initial;
  return {
    read: () => value,
    write: (p) => {
      value = p;
    },
  };
}

/** An in-memory Guide_Progress store (16.8). */
export function memoryOnboarding(
  initial: GuideProgress = { kind: 'not-started' },
): OnboardingStore {
  let value = initial;
  return {
    read: () => value,
    write: (p) => {
      value = p;
    },
  };
}

/** Renders the whole app with an injected `loadCase`, so no worker is ever created (2.7). */
export function renderApp(options: RenderAppOptions = {}) {
  const data = caseDataFrom(options);
  const deps: AppDeps = {
    loadCase: options.loadCase ?? vi.fn(() => Promise.resolve(data)),
    fetch:
      options.fetch ??
      (vi.fn(() =>
        Promise.reject(new Error('fetch is not available in tests')),
      ) as unknown as typeof fetch),
    preferences: options.preferences ?? memoryPreferences(),
    onboarding: options.onboarding ?? memoryOnboarding(),
    ...(options.reduceEffects === undefined
      ? {}
      : { reduceEffects: options.reduceEffects }),
    ...(options.view3d === undefined ? {} : { view3d: options.view3d }),
    ...(options.notebookPage === undefined
      ? {}
      : { notebookPage: options.notebookPage }),
    ...(options.underTheHood === undefined
      ? {}
      : { underTheHood: options.underTheHood }),
    ...(options.audio === undefined ? {} : { audio: options.audio }),
    ...(options.sceneLoader === undefined
      ? {}
      : { sceneLoader: options.sceneLoader }),
    ...(options.ticker === undefined ? {} : { ticker: options.ticker }),
  };
  const user = userEvent.setup();
  const utils = render(<App deps={deps} />);
  return { ...utils, user, deps, data };
}

export interface RenderPanelOptions {
  state?: UiState;
  data?: CaseData;
  dispatch?: Dispatch<Action>;
}

function Providers({
  state,
  data,
  dispatch,
  children,
}: {
  state: UiState;
  data: CaseData;
  dispatch: Dispatch<Action>;
  children: ReactNode;
}): React.JSX.Element {
  const pins = useMemo(
    () => visiblePins(state, data.index),
    [state, data.index],
  );
  const pinState = useMemo(
    () => ({
      pinned: new Set<string>(pins),
      full: state.pinSet.length >= MAX_PINS,
    }),
    [pins, state.pinSet.length],
  );
  return (
    <DispatchContext.Provider value={dispatch}>
      <CaseDataContext.Provider value={data}>
        <PinStateContext.Provider value={pinState}>
          {children}
        </PinStateContext.Provider>
      </CaseDataContext.Provider>
    </DispatchContext.Provider>
  );
}

/** Renders one panel with the contexts for a fixed state. `dispatch` is a spy by default. */
export function renderPanel(ui: ReactNode, options: RenderPanelOptions = {}) {
  const data = options.data ?? caseDataFor();
  const state = options.state ?? readyState(data);
  const dispatch = options.dispatch ?? vi.fn();
  const user = userEvent.setup();
  const utils = render(
    <Providers state={state} data={data} dispatch={dispatch}>
      {ui}
    </Providers>,
  );
  return { ...utils, user, dispatch, state, data };
}

function Harness({
  initial,
  data,
  children,
}: {
  initial: UiState;
  data: CaseData;
  children: (state: UiState) => ReactNode;
}): React.JSX.Element {
  const [state, dispatch] = useReducer(reducer, initial);
  return (
    <Providers state={state} data={data} dispatch={dispatch}>
      {children(state)}
    </Providers>
  );
}

/** Renders panels driven by the real reducer, so a click changes the state they read. */
export function renderWithReducer(
  children: (state: UiState) => ReactNode,
  options: { state?: UiState; data?: CaseData } = {},
) {
  const data = options.data ?? caseDataFor();
  const initial = options.state ?? readyState(data);
  const user = userEvent.setup();
  const utils = render(
    <Harness initial={initial} data={data}>
      {children}
    </Harness>,
  );
  return { ...utils, user, data };
}
