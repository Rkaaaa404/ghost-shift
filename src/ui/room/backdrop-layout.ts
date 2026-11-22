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

const rectPath = (r: Rect): string =>
  `M${r.x} ${r.y}h${r.width}v${r.height}h${-r.width}Z`;

/**
 * The lights-out shade (Should 29.2): the whole box with the seven part
 * rectangles cut out (fill rule even-odd). The shade dims the shed around the
 * parts and leaves each part as bright as with the lights on, as the scene's
 * lights-out look does (investigation-scene), so every part keeps its
 * contrast and the luminance step stays small.
 */
export const DIM_PATH: string = [
  `M0 0h${BACKDROP_WIDTH}v${BACKDROP_HEIGHT}h${-BACKDROP_WIDTH}Z`,
  ...WITNESSES.map((w) => rectPath(PART_RECTS[w])),
].join('');

/**
 * The lit beacon on the booth roof (Should 29.2): a lamp and five rays. The
 * rays are shape, so lit and unlit differ by more than colour (22.8). Its
 * bounding box is a small part of the drawing, far below the area at which a
 * flash counts (23.1).
 */
export const BEACON = {
  cx: 575,
  cy: 96,
  r: 8,
  /** Lines `[x1, y1, x2, y2]`. */
  rays: [
    [575, 84, 575, 76],
    [563, 96, 555, 96],
    [587, 96, 595, 96],
    [566.5, 87.5, 561, 82],
    [583.5, 87.5, 589, 82],
  ] as readonly (readonly [number, number, number, number])[],
  /** The housing under the lamp. */
  base: { x: 567, y: 104, width: 16, height: 6 } as Rect,
} as const;

/** The bounding box of the lit beacon, in drawing units. */
export const BEACON_BOX: Rect = (() => {
  const xs = BEACON.rays.flatMap((r) => [r[0], r[2]]);
  const ys = BEACON.rays.flatMap((r) => [r[1], r[3]]);
  const left = Math.min(...xs, BEACON.cx - BEACON.r);
  const right = Math.max(...xs, BEACON.cx + BEACON.r);
  const top = Math.min(...ys, BEACON.cy - BEACON.r);
  const bottom = Math.max(
    ...ys,
    BEACON.cy + BEACON.r,
    BEACON.base.y + BEACON.base.height,
  );
  return { x: left, y: top, width: right - left, height: bottom - top };
})();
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
