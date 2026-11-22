import { CASE_1_DEFAULT_SEED } from '../data/cases/case-1/scenario';
import { runCase } from '../sim';
import { WORKER_TIMEOUT_MS } from './constants';
import { loadCase } from './data/load-case';
import type { CaseData } from './data/load-case';
import { createPlcWorker } from './data/plc-worker';
import { browserAudioFactory, createAudioEngine } from './audio/audio-engine';
import type { AudioEngine } from './audio/audio-engine';
import type { Ticker } from './room/ticker';
import type { GuideProgress, NotebookPage } from './state/state';
import {
  createOnboardingStore,
  createPageStore,
  createPreferenceStore,
  createReduceEffectsStore,
  createUnderTheHoodStore,
  createView3dStore,
} from './storage';

/** Persists the Séance_Offline choice (12.2, 12.3). `read` is null when nothing valid is stored. */
export interface PreferenceStore {
  read(): boolean | null;
  write(value: boolean): void;
}

/** Persists Guide_Progress (16.8). `read` is `not-started` when nothing valid is stored. */
export interface OnboardingStore {
  read(): GuideProgress;
  write(progress: GuideProgress): void;
}

/** Persists the last active Notebook Page (Should 31.3). `read` is null when nothing valid is stored. */
export interface PageStore {
  read(): NotebookPage | null;
  write(page: NotebookPage): void;
}

/** Everything `App` needs from the outside, so tests can inject all of it (2.7). */
export interface AppDeps {
  loadCase: () => Promise<CaseData>;
  fetch: typeof fetch;
  preferences: PreferenceStore;
  /** The Reduce effects preference (Should 23.3); kept in memory when absent. */
  reduceEffects?: PreferenceStore;
  /** The "3D view" preference (Should 29.3); on when absent or nothing is stored. */
  view3d?: PreferenceStore;
  /** The last active Notebook Page (Should 31.3); Machines when absent or nothing is stored. */
  notebookPage?: PageStore;
  /** The Under the hood flag (Should 31.3); off when absent or nothing is stored. */
  underTheHood?: PreferenceStore;
  /** Guide_Progress; read once at start and written when it changes. Defaults to localStorage. */
  onboarding?: OnboardingStore;
  /** Sound (Should 23.1); silent when absent. */
  audio?: AudioEngine;
  /** Test-only override for the scene module; production code leaves it unset. */
  sceneLoader?: () => Promise<unknown>;
  /** The playback clock and frames (D3); the browser ticker when absent. */
  ticker?: Ticker;
}

/** Resolves after the loading state has had a chance to paint. */
function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    // A hidden tab never runs animation frames, so a timer also ends the wait.
    const fallback = setTimeout(resolve, 250);
    requestAnimationFrame(() => {
      setTimeout(() => {
        clearTimeout(fallback);
        resolve();
      }, 0);
    });
  });
}

/**
 * The deps used in the browser. The case loads once per page: the promise is
 * memoized, so StrictMode's double effect cannot build the ledger twice (2.1).
 * A failed load clears the memo, so Retry starts a fresh attempt (2.5).
 */
export function createBrowserDeps(): AppDeps {
  let memo: Promise<CaseData> | null = null;
  return {
    loadCase: () => {
      if (memo === null) {
        const attempt = loadCase({
          createWorker: createPlcWorker,
          buildOnMainThread: () =>
            runCase('case-1', CASE_1_DEFAULT_SEED).ledger,
          importCache: () =>
            import('../data/cases/case-1/testimony-cache.json').then(
              (m) => m.default,
            ),
          afterPaint,
          workerTimeoutMs: WORKER_TIMEOUT_MS,
        });
        memo = attempt;
        attempt.catch(() => {
          if (memo === attempt) memo = null;
        });
      }
      return memo;
    },
    fetch: globalThis.fetch.bind(globalThis),
    preferences: createPreferenceStore(),
    reduceEffects: createReduceEffectsStore(),
    view3d: createView3dStore(),
    notebookPage: createPageStore(),
    underTheHood: createUnderTheHoodStore(),
    onboarding: createOnboardingStore(),
    audio: createAudioEngine(browserAudioFactory()),
  };
}
