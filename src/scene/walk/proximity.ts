/** Which witness the player stands near (night-atmosphere, requirement 4.1). Pure. */
import type { Witness } from '../model';
import { PART_ORDER } from '../witness-parts';
import { boxDistance, WALK_BOXES, type Box, type Point } from './collision';

/**
 * The witness whose hit box is nearest the player in the floor plane, if that distance is
 * at most `reach`. A tie goes to the earlier witness in PART_ORDER. `boxes` defaults to the
 * seven hit boxes; the tests pass their own to reach an exact tie.
 */
export function nearestWitness(
  p: Point,
  reach: number,
  boxes: Record<Witness, Box> = WALK_BOXES,
): Witness | null {
  let best: Witness | null = null;
  let bestD = Infinity;
  for (const w of PART_ORDER) {
    const d = boxDistance(p, boxes[w]);
    if (d <= reach && d < bestD) {
      best = w;
      bestD = d;
    }
  }
  return best;
}
