import { describe, expect, it } from 'vitest';
import { wallClock } from '../engine';
import { deriveSceneViewModel } from './scene-model';
import type { SceneFlags } from './scene-model';
import { defaultLedger } from './test-support/ledgers';

const FLAGS: SceneFlags = {
  phase: 'investigation',
  reducedMotion: false,
  selectedWitness: 'drive',
};

function model(c: number) {
  return deriveSceneViewModel(defaultLedger(), c, FLAGS);
}

describe('deriveSceneViewModel (16.6)', () => {
  it('turns the beacon on at 380, the second the torque warning latches', () => {
    expect(model(379).beaconOn).toBe(false);
    expect(model(380).beaconOn).toBe(true);
    expect(model(380).status.torqueWarning).toBe(true);
    expect(model(381).beaconOn).toBe(true);
  });

  it('keeps the lights on at 604 and kills them at 605', () => {
    expect(model(604).lightsOn).toBe(true);
    expect(model(605).lightsOn).toBe(false);
    expect(model(605).status.thermalTrip).toBe(true);
    expect(model(605).status.eStop).toBe(true);
    expect(model(605).status.run).toBe(false);
  });

  it('shows the belt below 1150 rpm at 371', () => {
    expect(model(370).raw.SPD).toBeGreaterThanOrEqual(1150);
    expect(model(371).raw.SPD).toBeLessThan(1150);
  });

  it('keeps The Night Watch silent at 339 and not at 340', () => {
    const night = (c: number) =>
      model(c).witnesses.find((w) => w.witness === 'night-watch');
    expect(night(339)?.silent).toBe(true);
    expect(night(340)?.silent).toBe(false);
  });

  it('lists the witnesses with names and passes the flags through', () => {
    const m = deriveSceneViewModel(defaultLedger(), 660, {
      phase: 'cold-open',
      reducedMotion: true,
      selectedWitness: null,
    });
    expect(m.witnesses).toHaveLength(7);
    expect(m.witnesses.every((w) => w.name.length > 0)).toBe(true);
    expect(m.phase).toBe('cold-open');
    expect(m.reducedMotion).toBe(true);
    expect(m.selectedWitness).toBeNull();
    expect(m.clock).toBe(wallClock(660));
    expect(m.cursor).toBe(660);
  });

  it('marks a witness checked only when the flag names it', () => {
    const none = model(660).witnesses.map((w) => w.checked);
    expect(none.every((c) => c === false)).toBe(true);
    const m = deriveSceneViewModel(defaultLedger(), 660, {
      ...FLAGS,
      checkedWitnesses: ['stator', 'bearing'],
    });
    expect(
      m.witnesses.filter((w) => w.checked).map((w) => w.witness),
    ).toEqual(['stator', 'bearing']);
  });

  it('contains no evidence ID in the serialized model', () => {
    for (const c of [0, 340, 380, 605, 900]) {
      expect(JSON.stringify(model(c))).not.toContain('EV-');
    }
  });
});
