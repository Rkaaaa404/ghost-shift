import type { OnboardingStore, PreferenceStore } from './app-deps';
import {
  ONBOARDING_STORAGE_KEY,
  REDUCE_EFFECTS_STORAGE_KEY,
  SEANCE_STORAGE_KEY,
  VIEW_3D_STORAGE_KEY,
} from './constants';
import { progressFromStorage, progressToStorage } from './onboarding/guide';
import type { GuideProgress } from './state/state';

/**
 * A stored on/off preference. Every access to storage, including getting the
 * `Storage` object, sits in a try/catch. When storage throws or is missing,
 * the value lives in memory for the session and no error is shown.
 */
function createBooleanStore(
  key: string,
  getStorage: () => Storage,
): PreferenceStore {
  let memory: boolean | null = null;
  return {
    read() {
      try {
        const stored = getStorage().getItem(key);
        if (stored === 'on') return true;
        if (stored === 'off') return false;
        return memory;
      } catch {
        return memory;
      }
    },
    write(value) {
      memory = value;
      try {
        getStorage().setItem(key, value ? 'on' : 'off');
      } catch {
        // Kept in memory only.
      }
    },
  };
}

/** The Séance_Offline preference (12.2 to 12.4). */
export function createPreferenceStore(
  getStorage: () => Storage = () => window.localStorage,
): PreferenceStore {
  return createBooleanStore(SEANCE_STORAGE_KEY, getStorage);
}

/** The Reduce effects preference (Should 23.3), stored like the séance preference. */
export function createReduceEffectsStore(
  getStorage: () => Storage = () => window.localStorage,
): PreferenceStore {
  return createBooleanStore(REDUCE_EFFECTS_STORAGE_KEY, getStorage);
}

/** The "3D view" preference (Should 29.3), stored like Reduce effects. */
export function createView3dStore(
  getStorage: () => Storage = () => window.localStorage,
): PreferenceStore {
  return createBooleanStore(VIEW_3D_STORAGE_KEY, getStorage);
}

/**
 * Guide_Progress (16.8). Every access is in a try/catch; an invalid or missing
 * value, or storage that throws, reads as not started, or as the value written
 * earlier in this session.
 */
export function createOnboardingStore(
  getStorage: () => Storage = () => window.localStorage,
): OnboardingStore {
  let memory: GuideProgress | null = null;
  return {
    read() {
      try {
        const stored = getStorage().getItem(ONBOARDING_STORAGE_KEY);
        const parsed = progressFromStorage(stored);
        return parsed.kind === 'not-started' && memory !== null
          ? memory
          : parsed;
      } catch {
        return memory ?? { kind: 'not-started' };
      }
    },
    write(progress) {
      memory = progress;
      const value = progressToStorage(progress);
      if (value === null) return;
      try {
        getStorage().setItem(ONBOARDING_STORAGE_KEY, value);
      } catch {
        // Kept in memory only.
      }
    },
  };
}
