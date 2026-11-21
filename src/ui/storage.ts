import { SEANCE_STORAGE_KEY } from './constants';
import type { PreferenceStore } from './app-deps';

/**
 * The Séance_Offline preference (12.2 to 12.4). Every access to storage,
 * including getting the `Storage` object, sits in a try/catch. When storage
 * throws or is missing, the value lives in memory for the session and no error
 * is shown.
 */
export function createPreferenceStore(
  getStorage: () => Storage = () => window.localStorage,
): PreferenceStore {
  let memory: boolean | null = null;
  return {
    read() {
      try {
        const stored = getStorage().getItem(SEANCE_STORAGE_KEY);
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
        getStorage().setItem(SEANCE_STORAGE_KEY, value ? 'on' : 'off');
      } catch {
        // Kept in memory only.
      }
    },
  };
}
