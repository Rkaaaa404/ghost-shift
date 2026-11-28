import type { SceneViewModel, Witness } from '../model';

const ALL: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'logbook',
  'bearing',
  'day-shift',
  'night-watch',
];

/** A hand-built Model (no ledger): investigation phase, quiet readings, everything on. */
export function makeModel(over: Partial<SceneViewModel> = {}): SceneViewModel {
  return {
    phase: 'investigation',
    cursor: 100,
    clock: '',
    raw: { CUR: 100, TMP: 600, SPD: 1200, VIB: 100 },
    status: {
      run: true,
      torqueWarning: false,
      thermalTrip: false,
      eStop: false,
    },
    beaconOn: false,
    lightsOn: true,
    witnesses: ALL.map((witness) => ({
      witness,
      name: `The ${witness}`,
      silent: false,
      checked: false,
    })),
    selectedWitness: null,
    reducedMotion: false,
    ...over,
  };
}

export function withRaw(
  raw: Partial<SceneViewModel['raw']>,
  over: Partial<SceneViewModel> = {},
): SceneViewModel {
  const base = makeModel(over);
  return { ...base, raw: { ...base.raw, ...raw } };
}
