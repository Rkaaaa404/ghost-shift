import { useEffect, useRef, useState } from 'react';
import type { FailReason } from '../health/fail-reason';
import { loadLine3, peekLine3, type Line3Parts } from './line3';

/**
 * The shed's parts once the GLB is loaded, or null while loading or after a failure.
 * A failure is reported once through `onFail('asset-error')`; nothing is reported after unmount.
 */
export function useLine3(onFail: (reason: FailReason) => void): Line3Parts | null {
  const [parts, setParts] = useState<Line3Parts | null>(() => peekLine3());
  const failRef = useRef(onFail);

  useEffect(() => {
    failRef.current = onFail;
  }, [onFail]);

  useEffect(() => {
    if (parts !== null) return undefined;
    let live = true;
    loadLine3().then(
      (loaded) => {
        if (live) setParts(loaded);
      },
      () => {
        if (live) failRef.current('asset-error');
      },
    );
    return () => {
      live = false;
    };
  }, [parts]);

  return parts;
}
