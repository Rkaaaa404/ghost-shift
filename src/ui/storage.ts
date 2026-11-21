import { REDUCE_EFFECTS_STORAGE_KEY, SEANCE_STORAGE_KEY } from './constants';
import type { PreferenceStore } from './app-deps';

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
