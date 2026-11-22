import { WITNESSES } from '../../engine';
import type { Witness } from '../../sim';
import { copy } from '../copy';

/**
 * The static Hotspot table of the 2D Backdrop (4.4, D10). One entry per
 * witness, in `WITNESSES` order, which is also the order of `PART_ORDER` in
 * `src/scene/witness-parts.ts` (its twin: the part words below repeat that
 * file's `WITNESS_PARTS` labels through `copy.backdrop`).
 *
 * The drawing and the Hotspots share one set of rectangles in the 640 × 360
 * drawing box, so a Hotspot always sits over the part it names. Percentages
 * are of the box, so they hold at any size.
 */

export const BACKDROP_WIDTH = 640;
export const BACKDROP_HEIGHT = 360;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Where each witness's part is drawn, in drawing units. Every rectangle is at
 * least 24 units on each side, so its Hotspot is at least 24 CSS px at the
 * smallest box (640 × 360).
 */
export const PART_RECTS: Readonly<Record<Witness, Rect>> = {
  drive: { x: 468, y: 128, width: 39, height: 144 },
  stator: { x: 410, y: 205, width: 52, height: 60 },
  belt: { x: 60, y: 230, width: 320, height: 30 },
  logbook: { x: 552, y: 175, width: 38, height: 95 },
  bearing: { x: 380, y: 215, width: 28, height: 40 },
  'day-shift': { x: 522, y: 140, width: 27, height: 28 },
  'night-watch': { x: 596, y: 205, width: 28, height: 32 },
};

export interface HotspotSpec {
  witness: Witness;
  /** The part word, for example "conveyor belt". */
  part: string;
  /** Percent of the 16:9 box. */
  left: number;
  top: number;
  width: number;
  height: number;
}

const percent = (value: number, whole: number): number =>
  Math.round((value / whole) * 1000) / 10;

export const HOTSPOTS: readonly HotspotSpec[] = WITNESSES.map((witness) => {
  const r = PART_RECTS[witness];
  return {
    witness,
    part: copy.backdrop[witness],
    left: percent(r.x, BACKDROP_WIDTH),
    top: percent(r.y, BACKDROP_HEIGHT),
    width: percent(r.width, BACKDROP_WIDTH),
    height: percent(r.height, BACKDROP_HEIGHT),
  };
});
