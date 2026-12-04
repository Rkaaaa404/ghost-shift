import { describe, expect, it } from 'vitest';
import { PART_ORDER, WITNESS_PARTS } from '../witness-parts';
import { aabbFromHitBox, boxDistance, isClear, resolveMove, WALK_BOXES, WALK_OBSTACLES, type Box } from './collision';
import { PLAYER_RADIUS, REACH, ROOM_BOUNDS, SPAWN } from './walk-constants';

const GRID = 0.1;

describe('collision', () => {
  it('turns the seven hit boxes into floor-plane boxes', () => {
    expect(WALK_OBSTACLES).toHaveLength(PART_ORDER.length);
    const drive = aabbFromHitBox(WITNESS_PARTS.drive.hitBox);
    expect(drive.minX).toBeCloseTo(2.7, 9);
    expect(drive.maxX).toBeCloseTo(3.5, 9);
    expect(drive.minZ).toBeCloseTo(-1.7, 9);
    expect(drive.maxZ).toBeCloseTo(-1.1, 9);
    expect(WALK_BOXES.drive).toEqual(drive);
  });

  it('stops at the belt face in the requirement 3.4 example (radius 0.3)', () => {
    const r = resolveMove({ x: 0, z: 1.5 }, { x: 0, z: 0.5 }, 0.3, [WALK_BOXES.belt], ROOM_BOUNDS);
    expect(r.x).toBeCloseTo(0, 6);
    expect(r.z).toBeCloseTo(0.9, 6);
  });

  it('slides along a face and keeps the parallel part of the move', () => {
    const r = resolveMove({ x: -1, z: 1.5 }, { x: -0.5, z: 0.5 }, 0.3, [WALK_BOXES.belt], ROOM_BOUNDS);
    expect(r.x).toBeCloseTo(-0.5, 9);
    expect(r.z).toBeCloseTo(0.9, 6);
  });

  it('stops at the room bounds shrunk by the radius', () => {
    const r = resolveMove({ x: 0, z: 0 }, { x: 20, z: 0 }, PLAYER_RADIUS, [], ROOM_BOUNDS);
    expect(r.x).toBeCloseTo(ROOM_BOUNDS.maxX - PLAYER_RADIUS, 6);
    expect(r.z).toBe(0);
  });

  it('a zero step returns the start position', () => {
    const from = { x: 0, z: 2 };
    expect(resolveMove(from, from, PLAYER_RADIUS, WALK_OBSTACLES, ROOM_BOUNDS)).toEqual(from);
  });

  it('the spawn point is a valid position', () => {
    expect(isClear(SPAWN, PLAYER_RADIUS, WALK_OBSTACLES, ROOM_BOUNDS)).toBe(true);
  });

  it('every witness has a valid grid position within reach of its hit box', () => {
    for (const w of PART_ORDER) {
      let found = false;
      for (let x = ROOM_BOUNDS.minX; x <= ROOM_BOUNDS.maxX + 1e-9 && !found; x += GRID) {
        for (let z = ROOM_BOUNDS.minZ; z <= ROOM_BOUNDS.maxZ + 1e-9 && !found; z += GRID) {
          const p = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
          if (!isClear(p, PLAYER_RADIUS, WALK_OBSTACLES, ROOM_BOUNDS)) continue;
          if (boxDistance(p, WALK_BOXES[w]) <= REACH) found = true;
        }
      }
      expect(found, w).toBe(true);
    }
  });

  it('boxDistance is zero inside the box and the gap outside it', () => {
    const b: Box = { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
    expect(boxDistance({ x: 0.5, z: 0.5 }, b)).toBe(0);
    expect(boxDistance({ x: 2, z: 0.5 }, b)).toBeCloseTo(1, 9);
    expect(boxDistance({ x: 2, z: 2 }, b)).toBeCloseTo(Math.SQRT2, 9);
  });
});
