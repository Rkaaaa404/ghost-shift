import { Box3, Vector3 } from 'three';
import type { VisualParams } from './mapping';
import type { Witness } from './model';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';

/** One world-space box per witness, from the hit-box table. */
export function proxyBoxes(): Record<Witness, Box3> {
  const out = {} as Record<Witness, Box3>;
  for (const w of PART_ORDER) {
    const { center, size } = WITNESS_PARTS[w].hitBox;
    out[w] = new Box3().setFromCenterAndSize(
      new Vector3(...center),
      new Vector3(...size),
    );
  }
  return out;
}

/** Same formula as r3f's default `events.compute` (S3). */
export function ndcFromOffset(
  offsetX: number,
  offsetY: number,
  width: number,
  height: number,
): { x: number; y: number } {
  return {
    x: (offsetX / width) * 2 - 1,
    y: -(offsetY / height) * 2 + 1,
  };
}

/** The witness a click selects, or null when the scene is not selectable (7.8). */
export function selectTarget(
  params: Pick<VisualParams, 'selectable'>,
  witness: Witness,
): Witness | null {
  return params.selectable ? witness : null;
}

/** Keyboard focus wins over pointer hover (7.4). */
export function outlineTarget(
  focused: Witness | null,
  hovered: Witness | null,
): Witness | null {
  return focused ?? hovered;
}
