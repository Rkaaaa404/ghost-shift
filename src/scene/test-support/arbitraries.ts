import * as fc from 'fast-check';
import type { SceneViewModel, Witness } from '../model';

/** Model arbitraries for the scene property tests. Test code only (P11). */

export const WITNESS_LIST: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'logbook',
  'bearing',
  'day-shift',
  'night-watch',
];

export const BOUNDARY_CURSORS: readonly number[] = [
  339, 340, 370, 371, 379, 380, 604, 605, 660,
];

const arbRaw: fc.Arbitrary<number | null> = fc.oneof(
  fc.integer({ min: -100_000, max: 100_000 }),
  fc.constant(null),
  fc.constant(Number.NaN),
  fc.constant(Number.POSITIVE_INFINITY),
  fc.constant(Number.NEGATIVE_INFINITY),
  fc.double(),
);

const arbCursor: fc.Arbitrary<number> = fc.oneof(
  fc.constantFrom(...BOUNDARY_CURSORS),
  fc.integer({ min: 0, max: 900 }),
);

const arbSelected: fc.Arbitrary<Witness | null> = fc.oneof(
  fc.constantFrom<Witness | null>(...WITNESS_LIST),
  fc.constant<Witness | null>(null),
  fc.string().map((s) => s as Witness),
);

const arbWitnessEntries: fc.Arbitrary<SceneViewModel['witnesses']> = fc
  .tuple(
    fc.shuffledSubarray([...WITNESS_LIST], { minLength: 0, maxLength: 7 }),
    fc.array(fc.tuple(fc.string(), fc.boolean()), {
      minLength: 7,
      maxLength: 7,
    }),
  )
  .map(([subset, extras]) =>
    subset.map((witness, i) => {
      const [name, silent] = extras[i] as [string, boolean];
      return { witness, name, silent, checked: !silent };
    }),
  );

/** Any Model, including null, NaN, infinite and fractional readings, both phases, any witness subset. */
export function arbModel(): fc.Arbitrary<SceneViewModel> {
  return fc
    .record({
      phase: fc.constantFrom<SceneViewModel['phase']>(
        'cold-open',
        'investigation',
      ),
      cursor: arbCursor,
      CUR: arbRaw,
      TMP: arbRaw,
      SPD: arbRaw,
      VIB: arbRaw,
      run: fc.boolean(),
      torqueWarning: fc.boolean(),
      thermalTrip: fc.boolean(),
      eStop: fc.boolean(),
      beaconOn: fc.boolean(),
      lightsOn: fc.boolean(),
      witnesses: arbWitnessEntries,
      selectedWitness: arbSelected,
      reducedMotion: fc.boolean(),
    })
    .map((r): SceneViewModel => ({
      phase: r.phase,
      cursor: r.cursor,
      clock: '',
      raw: { CUR: r.CUR, TMP: r.TMP, SPD: r.SPD, VIB: r.VIB },
      status: {
        run: r.run,
        torqueWarning: r.torqueWarning,
        thermalTrip: r.thermalTrip,
        eStop: r.eStop,
      },
      beaconOn: r.beaconOn,
      lightsOn: r.lightsOn,
      witnesses: r.witnesses,
      selectedWitness: r.selectedWitness,
      reducedMotion: r.reducedMotion,
    }));
}

export interface SequenceStep {
  dtMs: number;
  model: SceneViewModel;
}

export interface ModelSequence {
  /** Cursor at which the lights go out (latched). */
  bLights: number;
  /** Cursor at which the torque warning latches. */
  bBeacon: number;
  steps: SequenceStep[];
}

/**
 * A scrub: 1 to 60 steps of (dtMs in [0, 400], cursor in [0, 900], reducedMotion), with
 * `lightsOn = cursor < bLights` and `beaconOn = cursor >= bBeacon` (latched, as in register-map.md).
 */
export function arbModelSequence(): fc.Arbitrary<ModelSequence> {
  const arbStep = fc.tuple(
    fc.integer({ min: 0, max: 400 }),
    fc.integer({ min: 0, max: 900 }),
    fc.boolean(),
    arbModel(),
  );
  return fc
    .tuple(
      fc.integer({ min: 0, max: 900 }),
      fc.integer({ min: 0, max: 900 }),
      fc.array(arbStep, { minLength: 1, maxLength: 60 }),
    )
    .map(([bLights, bBeacon, raw]) => ({
      bLights,
      bBeacon,
      steps: raw.map(([dtMs, cursor, reducedMotion, base]) => {
        const lightsOn = cursor < bLights;
        const beaconOn = cursor >= bBeacon;
        const model: SceneViewModel = {
          ...base,
          cursor,
          reducedMotion,
          lightsOn,
          beaconOn,
          status: {
            ...base.status,
            torqueWarning: beaconOn,
            thermalTrip: !lightsOn,
            eStop: !lightsOn,
          },
        };
        return { dtMs, model };
      }),
    }));
}
