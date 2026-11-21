import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Witness } from './model';
import { PART_ORDER, WITNESS_PARTS } from './witness-parts';

const SEVEN: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'logbook',
  'bearing',
  'day-shift',
  'night-watch',
];

function boxOf(w: Witness): Box3 {
  const { center, size } = WITNESS_PARTS[w].hitBox;
  return new Box3().setFromCenterAndSize(
    new Vector3(...center),
    new Vector3(...size),
  );
}

describe('P12 witness parts', () => {
  it('lists the seven witnesses once each, in the 7.1 order', () => {
    expect([...PART_ORDER]).toEqual([...SEVEN]);
    expect(new Set(PART_ORDER).size).toBe(7);
  });

  it('has a part for every listed witness and no other', () => {
    expect(Object.keys(WITNESS_PARTS).sort()).toEqual([...SEVEN].sort());
  });

  it('has unique plain-word labels with no time, number or safety wording', () => {
    const labels = SEVEN.map((w) => WITNESS_PARTS[w].label);
    expect(new Set(labels).size).toBe(7);
    for (const label of labels) {
      expect(label).toMatch(/^[A-Za-z ]+$/);
      expect(label).not.toMatch(
        /safe|danger|warning|hazard|lockout|shut|caution|avoid|\bEV-/i,
      );
    }
  });

  it('has hit boxes that do not overlap', () => {
    for (let i = 0; i < SEVEN.length; i += 1) {
      for (let j = i + 1; j < SEVEN.length; j += 1) {
        const a = SEVEN[i] as Witness;
        const b = SEVEN[j] as Witness;
        expect(
          boxOf(a).intersectsBox(boxOf(b)),
          `${a} overlaps ${b}`,
        ).toBe(false);
      }
    }
  });

  it('places each marker above its own hit box', () => {
    for (const w of SEVEN) {
      const part = WITNESS_PARTS[w];
      expect(part.markerAt[1]).toBeGreaterThan(boxOf(w).max.y);
    }
  });
});
