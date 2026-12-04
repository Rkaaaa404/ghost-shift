import { describe, expect, it } from 'vitest';
import { PART_ORDER } from '../witness-parts';
import { WALK_BOXES } from './collision';
import { nearestWitness } from './proximity';
import { REACH } from './walk-constants';

describe('nearestWitness', () => {
  it('returns each witness at the centre of its own hit box', () => {
    for (const w of PART_ORDER) {
      const b = WALK_BOXES[w];
      const centre = { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
      expect(nearestWitness(centre, REACH), w).toBe(w);
    }
  });

  it('returns null far from every witness', () => {
    expect(nearestWitness({ x: 50, z: 50 }, REACH)).toBeNull();
  });

  it('returns null just beyond reach and the witness just inside it', () => {
    const belt = WALK_BOXES.belt;
    const inside = { x: belt.minX - REACH + 0.01, z: (belt.minZ + belt.maxZ) / 2 };
    expect(nearestWitness(inside, REACH)).toBe('belt');
    const outside = { x: belt.minX - REACH - 0.01, z: (belt.minZ + belt.maxZ) / 2 };
    expect(nearestWitness(outside, REACH)).toBeNull();
  });

  it('a tie goes to the earlier witness in PART_ORDER', () => {
    // Two witnesses with the same box are exactly equally far from every point.
    const same = WALK_BOXES.stator;
    const boxes = { ...WALK_BOXES, drive: same, stator: same };
    expect(PART_ORDER.indexOf('drive')).toBeLessThan(PART_ORDER.indexOf('stator'));
    expect(nearestWitness({ x: 2.0, z: -3.0 }, REACH, boxes)).toBe('drive');
    expect(nearestWitness({ x: 2.0, z: -3.0 }, REACH)).toBe('stator');
  });
});
