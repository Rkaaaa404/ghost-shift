import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

/**
 * True while the tab is visible and the root element intersects the viewport (10.4).
 * Listeners are removed on unmount.
 */
export function useVisible(rootRef: RefObject<Element | null>): boolean {
  const [tabVisible, setTabVisible] = useState(
    () => document.visibilityState === 'visible',
  );
  const [onScreen, setOnScreen] = useState(true);

  useEffect(() => {
    const onChange = (): void => {
      setTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onChange);
    onChange();
    return () => {
      document.removeEventListener('visibilitychange', onChange);
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (root === null || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const last = entries[entries.length - 1];
        if (last) setOnScreen(last.isIntersecting);
      },
      { threshold: 0 },
    );
    observer.observe(root);
    return () => {
      observer.disconnect();
    };
  }, [rootRef]);

  return tabVisible && onScreen;
}
