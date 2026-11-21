import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useReducedMotion } from '../a11y/use-reduced-motion';
import { SimulatedLabel } from '../components/SimulatedLabel';
import { copy } from '../copy';

/**
 * The cold open (requirement 3): static text only. It reads nothing from the
 * ledger, so it can never show anything the player has not earned (3.6).
 * The button, Enter, Space and Escape all dismiss it at once.
 */
export function ColdOpen({
  onOpen,
  scene = null,
}: {
  onOpen: () => void;
  /** Optional scene slot; this component reads nothing from it. */
  scene?: ReactNode;
}): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    button.current?.focus();
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (
        event.key === 'Escape' ||
        event.key === 'Enter' ||
        event.key === ' '
      ) {
        event.preventDefault();
        onOpen();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onOpen]);

  return (
    <main className="gs-screen gs-cold-open">
      <div className="gs-cold-open-alarm">
        <div
          className="gs-beacon"
          aria-hidden="true"
          data-motion={reducedMotion ? 'reduced' : 'full'}
        />
        <span>{copy.coldOpen.alarm}</span>
      </div>
      {scene}
      <p className="gs-cold-open-line">{copy.coldOpen.stopped}</p>
      <h1>{copy.coldOpen.title}</h1>
      <SimulatedLabel />
      <button ref={button} type="button" onClick={onOpen}>
        {copy.coldOpen.open}
      </button>
    </main>
  );
}
