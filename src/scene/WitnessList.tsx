import { useRef } from 'react';
import type { JSX, KeyboardEvent, RefObject } from 'react';
import type { SceneViewModel, Witness } from './model';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';

export interface WitnessListProps {
  model: Pick<SceneViewModel, 'phase' | 'witnesses' | 'selectedWitness'>;
  /** The witness whose part the pointer is over, or null. */
  hovered: Witness | null;
  onSelectWitness: (witness: Witness) => void;
  /** Reports the witness whose button has focus, or null when focus leaves a button. */
  onFocusChange: (witness: Witness | null) => void;
  toolbarRef?: RefObject<HTMLDivElement | null>;
}

function nameOf(model: WitnessListProps['model'], witness: Witness): string {
  return model.witnesses.find((w) => w.witness === witness)?.name ?? witness;
}

/** The scene's keyboard route to the same seven witnesses the 3D parts select (7.3, 7.5). */
export function WitnessList({
  model,
  hovered,
  onSelectWitness,
  onFocusChange,
  toolbarRef,
}: WitnessListProps): JSX.Element | null {
  const buttons = useRef<Partial<Record<Witness, HTMLButtonElement | null>>>(
    {},
  );
  if (model.phase !== 'investigation') return null;

  const tabStop: Witness =
    model.selectedWitness !== null && PART_ORDER.includes(model.selectedWitness)
      ? model.selectedWitness
      : (PART_ORDER[0] as Witness);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const current = PART_ORDER.findIndex(
      (w) => buttons.current[w] === document.activeElement,
    );
    if (current < 0) return;
    const last = PART_ORDER.length - 1;
    let next: number;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = current === last ? 0 : current + 1;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = current === 0 ? last : current - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      default:
        return;
    }
    e.preventDefault();
    const target = PART_ORDER[next];
    if (target !== undefined) buttons.current[target]?.focus();
  };

  return (
    <div
      ref={toolbarRef}
      className="gs-scene-witnesses"
      role="toolbar"
      aria-label="Scene witnesses"
      aria-orientation="horizontal"
      onKeyDown={onKeyDown}
    >
      {PART_ORDER.map((w) => (
        <button
          key={w}
          ref={(el) => {
            buttons.current[w] = el;
          }}
          type="button"
          data-gs-scene-witness={w}
          aria-pressed={model.selectedWitness === w ? true : undefined}
          tabIndex={w === tabStop ? 0 : -1}
          data-hover={hovered === w ? 'true' : undefined}
          onClick={() => {
            onSelectWitness(w);
          }}
          onFocus={() => {
            onFocusChange(w);
          }}
          onBlur={() => {
            onFocusChange(null);
          }}
        >
          {`${nameOf(model, w)}, ${WITNESS_PARTS[w].label}`}
        </button>
      ))}
    </div>
  );
}
