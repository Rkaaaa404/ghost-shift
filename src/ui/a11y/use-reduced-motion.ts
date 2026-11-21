import { createContext, useContext, useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/** True while the player's "Reduce effects" switch is on (Should 23.3). */
export const ReduceEffectsContext = createContext(false);

function mediaQuery(): MediaQueryList | null {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
    ? window.matchMedia(QUERY)
    : null;
}

function subscribe(onChange: () => void): () => void {
  const mql = mediaQuery();
  if (mql === null) return () => undefined;
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

function getSnapshot(): boolean {
  return mediaQuery()?.matches ?? false;
}

/**
 * True while the player asks for reduced motion: the OS setting
 * (`prefers-reduced-motion: reduce`) or the "Reduce effects" switch, whichever
 * is on (17.5, Should 23.3).
 */
export function useReducedMotion(): boolean {
  const os = useSyncExternalStore(subscribe, getSnapshot, () => false);
  const switched = useContext(ReduceEffectsContext);
  return os || switched;
}
