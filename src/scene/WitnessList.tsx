import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import type { JSX, KeyboardEvent, RefObject } from 'react';
import type { SceneViewModel, Witness } from './model';
import { markerPercent } from './projection';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';

export interface WitnessListProps {
  model: Pick<SceneViewModel, 'phase' | 'witnesses' | 'selectedWitness'>;
  /** The witness whose part the pointer is over, or null. */
  hovered: Witness | null;
  onSelectWitness: (witness: Witness) => void;
  /** Reports the witness whose button has focus, or null when focus leaves a button. */
  onFocusChange: (witness: Witness | null) => void;
  toolbarRef?: RefObject<HTMLDivElement | null>;
  /** Walk_Mode: the list is a compact row with no inline positions (night-atmosphere D5). */
  walking?: boolean;
}

/** The Witness_Marker shapes: an empty diamond until a reply, a check mark after (D6). */
const GLYPH_UNCHECKED = '◇';
const GLYPH_CHECKED = '✓';
/** Static, so the scene never imports the copy module (the scene tests read these words). */
const DESCRIPTION_CHECKED = 'Asked';
const DESCRIPTION_UNCHECKED = 'Not asked yet';
/** Markers right of this share of the box put their label on the left, so it stays inside. */
const LABEL_LEFT_THRESHOLD = 65;
/** Until the box is measured: the widescreen Room_View. */
const DEFAULT_ASPECT = 16 / 9;

function nameOf(model: WitnessListProps['model'], witness: Witness): string {
  return model.witnesses.find((w) => w.witness === witness)?.name ?? witness;
}

function checkedOf(
  model: WitnessListProps['model'],
  witness: Witness,
): boolean {
  return model.witnesses.find((w) => w.witness === witness)?.checked ?? false;
}

/**
 * The scene's keyboard route to the same seven witnesses the 3D parts select (7.3,
 * 7.5). Each button is a 24 px Witness_Marker placed over its part by `markerPercent`
 * (gameplay-clarity D2, D3). The toolbar is still one tab stop, and the name stays
 * "<name>, <part>".
 */
export function WitnessList({
  model,
  hovered,
  onSelectWitness,
  onFocusChange,
  toolbarRef,
  walking = false,
}: WitnessListProps): JSX.Element | null {
  const buttons = useRef<Partial<Record<Witness, HTMLButtonElement | null>>>(
    {},
  );
  const localRef = useRef<HTMLDivElement | null>(null);
  const [roving, setRoving] = useState<Witness | null>(null);
  const [aspect, setAspect] = useState(DEFAULT_ASPECT);
  const idBase = useId();

  // Measures the list's own box, so each marker lands where its part is (D3).
  // Without a ResizeObserver (old engines, jsdom) the default aspect stays.
  useLayoutEffect(() => {
    const el = localRef.current;
    if (el === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box === undefined || box.width <= 0 || box.height <= 0) return;
      setAspect(box.width / box.height);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [model.phase]);

  const setToolbar = useCallback(
    (el: HTMLDivElement | null) => {
      localRef.current = el;
      if (toolbarRef !== undefined) toolbarRef.current = el;
    },
    [toolbarRef],
  );

  if (model.phase !== 'investigation') return null;

  const tabStop: Witness =
    model.selectedWitness !== null && PART_ORDER.includes(model.selectedWitness)
      ? model.selectedWitness
      : roving !== null && PART_ORDER.includes(roving)
        ? roving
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
      ref={setToolbar}
      className={walking ? 'gs-scene-witnesses gs-scene-witnesses--walk' : 'gs-scene-witnesses'}
      role="toolbar"
      aria-label="Scene witnesses"
      aria-orientation="horizontal"
      onKeyDown={onKeyDown}
    >
      {PART_ORDER.map((w) => {
        const name = nameOf(model, w);
        const checked = checkedOf(model, w);
        const { left, top } = markerPercent(w, aspect);
        return (
          <button
            key={w}
            ref={(el) => {
              buttons.current[w] = el;
            }}
            type="button"
            aria-label={`${name}, ${WITNESS_PARTS[w].label}`}
            aria-describedby={`${idBase}-${w}`}
            data-gs-scene-witness={w}
            data-checked={checked ? 'true' : 'false'}
            data-side={
              !walking && left > LABEL_LEFT_THRESHOLD ? 'left' : undefined
            }
            style={walking ? undefined : { left: `${left}%`, top: `${top}%` }}
            aria-pressed={model.selectedWitness === w ? true : undefined}
            tabIndex={w === tabStop ? 0 : -1}
            data-hover={hovered === w ? 'true' : undefined}
            onClick={() => {
              onSelectWitness(w);
            }}
            onFocus={() => {
              setRoving(w);
              onFocusChange(w);
            }}
            onBlur={() => {
              onFocusChange(null);
            }}
          >
            <span aria-hidden="true" className="gs-marker-glyph">
              {checked ? GLYPH_CHECKED : GLYPH_UNCHECKED}
            </span>
            <span aria-hidden="true" className="gs-marker-label">
              {name}
            </span>
          </button>
        );
      })}
      {PART_ORDER.map((w) => (
        <span
          key={`d-${w}`}
          id={`${idBase}-${w}`}
          className="gs-scene-description"
        >
          {checkedOf(model, w) ? DESCRIPTION_CHECKED : DESCRIPTION_UNCHECKED}
        </span>
      ))}
    </div>
  );
}
