import { describe, expect, it } from 'vitest';
import { CASE_1_DEFAULT_SEED } from '../data/cases/case-1/scenario';
import { runCase } from '../sim';
import { deriveSceneViewModel } from '../ui/scene-model';
import type { SceneFlags } from '../ui/scene-model';
import { toVisualParams } from './mapping';

// Contract with the published view model: the default-seed ledger of Case 1
// through the real `deriveSceneViewModel`, then the scene's mapping (D16).
const ledger = runCase('case-1', CASE_1_DEFAULT_SEED).ledger;

const INVESTIGATION: SceneFlags = {
  phase: 'investigation',
  reducedMotion: false,
  selectedWitness: null,
};

function paramsAt(cursor: number, flags: SceneFlags = INVESTIGATION) {
  return toVisualParams(deriveSceneViewModel(ledger, cursor, flags));
}

describe('scene view-model contract on the Case 1 ledger', () => {
  it('lights the beacon at 380 and not at 379', () => {
    expect(paramsAt(379).beaconLit).toBe(false);
    expect(paramsAt(380).beaconLit).toBe(true);
  });

  it('cuts the lights at 605 and not at 604', () => {
    expect(paramsAt(604).lightsOn).toBe(true);
    expect(paramsAt(605).lightsOn).toBe(false);
  });

  it('slows the belt from 370 to 371', () => {
    expect(paramsAt(371).beltUvRate).toBeLessThan(paramsAt(370).beltUvRate);
  });

  it('writes the night-watch clipboard at 340 and not at 339', () => {
    expect(paramsAt(339).notes.nightWatch).toBe('blank');
    expect(paramsAt(340).notes.nightWatch).toBe('written');
  });

  it('has no selectable part in the cold-open phase', () => {
    const p = paramsAt(0, { ...INVESTIGATION, phase: 'cold-open' });
    expect(p.selectable).toBe(false);
    expect(p.selectedPart).toBeNull();
  });
});
