import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sampleFrame, shakeOffset } from './animation';
import { frameloopFor } from './health/frameloop';
import { toVisualParams } from './mapping';
import type { SceneViewModel } from './model';
import { arbModel } from './test-support/arbitraries';
import {
  CHANNEL_RAMP_MS,
  busy,
  initChannel,
  updateChannel,
} from './transitions';

const RUNS = { numRuns: 200 };
const TIMEOUT = 60_000;

const MOTION_FIELDS = [
  'beltUvRate',
  'shakePx',
  'beaconSpin',
  'flickerDepth',
  'driftM',
] as const;

describe('P1 time independence', () => {
  it(
    'the evidence part of a frame does not depend on Animation_Time',
    () => {
      fc.assert(
        fc.property(
          arbModel(),
          fc.double({ min: 0, max: 1e9, noNaN: true }),
          fc.double({ min: 0, max: 1e9, noNaN: true }),
          fc.double({ min: 0, max: 0.999, noNaN: true }),
          (m, a1, a2, phase) => {
            const params = toVisualParams(m);
            expect(sampleFrame(params, a1, phase).evidence).toEqual(
              sampleFrame(params, a2, phase).evidence,
            );
          },
        ),
        RUNS,
      );
    },
    TIMEOUT,
  );
});

describe('P2 purity', () => {
  it(
    'toVisualParams neither mutates its argument nor depends on identity',
    () => {
      fc.assert(
        fc.property(arbModel(), (m) => {
          const before = structuredClone(m);
          const first = toVisualParams(m);
          expect(m).toEqual(before);
          expect(toVisualParams(structuredClone(m))).toEqual(first);
          expect(toVisualParams(m)).not.toBe(first);
        }),
        RUNS,
      );
    },
    TIMEOUT,
  );
});

describe('P3 totality', () => {
  it(
    'never throws and stays inside every range',
    () => {
      fc.assert(
        fc.property(arbModel(), (m) => {
          const p = toVisualParams(m);
          const nums = [
            p.beltUvRate,
            p.glow,
            p.shakePx,
            p.beaconSpin,
            p.flickerDepth,
            p.driftM,
          ];
          for (const n of nums) expect(Number.isFinite(n)).toBe(true);
          expect(p.beltUvRate).toBeGreaterThanOrEqual(0);
          expect(p.beltUvRate).toBeLessThanOrEqual(3);
          expect(p.glow).toBeGreaterThanOrEqual(0);
          expect(p.glow).toBeLessThanOrEqual(1);
          expect(p.shakePx).toBeGreaterThanOrEqual(0);
          expect(p.shakePx).toBeLessThanOrEqual(2);
          expect([0, Math.PI]).toContain(p.beaconSpin);
          expect([0, 0.18]).toContain(p.flickerDepth);
          expect([0, 0.25]).toContain(p.driftM);
          expect([
            'drive',
            'stator',
            'belt',
            'logbook',
            'bearing',
            'day-shift',
            'night-watch',
            null,
          ]).toContain(p.selectedPart);
        }),
        RUNS,
      );
    },
    TIMEOUT,
  );
});

const arbAnyNumber = fc.oneof(
  fc.integer({ min: -100_000, max: 100_000 }),
  fc.double({ noNaN: true }),
  fc.constant(Number.POSITIVE_INFINITY),
  fc.constant(Number.NEGATIVE_INFINITY),
);

describe('P4 monotonicity', () => {
  const cases = [
    ['SPD', 'beltUvRate'],
    ['TMP', 'glow'],
    ['VIB', 'shakePx'],
  ] as const;
  it.each(cases)(
    'a larger %s never lowers %s',
    (key, field) => {
      fc.assert(
        fc.property(arbModel(), arbAnyNumber, arbAnyNumber, (m, a, b) => {
          const x = Math.min(a, b);
          const y = Math.max(a, b);
          const lo: SceneViewModel = { ...m, raw: { ...m.raw, [key]: x } };
          const hi: SceneViewModel = { ...m, raw: { ...m.raw, [key]: y } };
          expect(toVisualParams(hi)[field]).toBeGreaterThanOrEqual(
            toVisualParams(lo)[field],
          );
        }),
        RUNS,
      );
    },
    TIMEOUT,
  );
});

describe('P5 reduced motion', () => {
  it(
    'leaves nothing animating and no ramp',
    () => {
      fc.assert(
        fc.property(
          arbModel(),
          fc.double({ min: 0, max: 1e9, noNaN: true }),
          fc.double({ min: 0, max: 1, noNaN: true }),
          fc.integer({ min: 0, max: 900 }),
          (base, a, target, cursor) => {
            const m: SceneViewModel = { ...base, reducedMotion: true };
            const p = toVisualParams(m);
            expect(p.animating).toBe(false);
            for (const f of MOTION_FIELDS) expect(p[f]).toBe(0);
            expect(shakeOffset(a, p.shakePx)).toEqual({ x: 0, y: 0 });
            for (const name of ['lights', 'beacon', 'glow'] as const) {
              const s = updateChannel(
                initChannel(1 - target, cursor, CHANNEL_RAMP_MS[name]),
                target,
                cursor + 1,
                a,
                true,
              );
              expect(s.rampLen).toBe(0);
              expect(busy(s)).toBe(false);
              expect(s.value).toBe(target);
            }
          },
        ),
        RUNS,
      );
    },
    TIMEOUT,
  );
});

/** Models that surely do not animate: Reduced_Motion is on. */
const arbStill: fc.Arbitrary<SceneViewModel> = arbModel().map((m) => ({
  ...m,
  reducedMotion: true,
}));

/** Models that surely animate: the belt runs and the beacon spins. */
const arbMoving: fc.Arbitrary<SceneViewModel> = fc
  .tuple(arbModel(), fc.integer({ min: 1, max: 1500 }))
  .map(([m, spd]) => ({
    ...m,
    reducedMotion: false,
    raw: { ...m.raw, SPD: spd },
  }));

describe('P7 frame-loop flag', () => {
  it(
    '`animating` is false exactly when every motion field is 0, in both branches',
    () => {
      const seen = { still: 0, moving: 0 };
      fc.assert(
        fc.property(
          fc.oneof(
            {
              weight: 1,
              arbitrary: arbStill.map((m) => ['still', m] as const),
            },
            {
              weight: 1,
              arbitrary: arbMoving.map((m) => ['moving', m] as const),
            },
            {
              weight: 1,
              arbitrary: arbModel().map((m) => ['any', m] as const),
            },
          ),
          ([branch, m]) => {
            const p = toVisualParams(m);
            const allZero = MOTION_FIELDS.every((f) => p[f] === 0);
            expect(p.animating).toBe(!allZero);
            if (branch === 'still') {
              seen.still += 1;
              expect(p.animating).toBe(false);
            }
            if (branch === 'moving') {
              seen.moving += 1;
              expect(p.animating).toBe(true);
            }
          },
        ),
        RUNS,
      );
      expect(seen.still).toBeGreaterThan(0);
      expect(seen.moving).toBeGreaterThan(0);
    },
    TIMEOUT,
  );
});

describe('P7 frame-loop rules', () => {
  /** Each branch of `frameloopFor` has its own weighted arbitrary. */
  const arbHidden = fc
    .tuple(arbModel(), fc.boolean())
    .map(([m, busyNow]) => ({
      branch: 'never' as const,
      visible: false,
      busy: busyNow,
      model: m,
    }));
  const arbAlways = fc
    .tuple(fc.oneof(arbMoving, arbModel()), fc.boolean())
    .map(([m, busyNow]) => ({
      branch: 'always' as const,
      visible: true,
      // Either the model animates (arbMoving) or a ramp runs; at least one holds.
      busy: toVisualParams(m).animating ? busyNow : true,
      model: m,
    }));
  const arbDemand = arbStill.map((m) => ({
    branch: 'demand' as const,
    visible: true,
    busy: false,
    model: m,
  }));

  it(
    'is never when hidden, always iff animating or busy, else demand, in all three branches',
    () => {
      const seen = { never: 0, always: 0, demand: 0 };
      fc.assert(
        fc.property(
          fc.oneof(
            { weight: 1, arbitrary: arbHidden },
            { weight: 1, arbitrary: arbAlways },
            { weight: 1, arbitrary: arbDemand },
          ),
          ({ branch, visible, busy: busyNow, model }) => {
            const animating = toVisualParams(model).animating;
            const result = frameloopFor({ visible, animating, busy: busyNow });
            seen[branch] += 1;
            if (!visible) expect(result).toBe('never');
            else expect(result).toBe(animating || busyNow ? 'always' : 'demand');
            expect(result).toBe(branch);
          },
        ),
        RUNS,
      );
      expect(seen.never).toBeGreaterThan(0);
      expect(seen.always).toBeGreaterThan(0);
      expect(seen.demand).toBeGreaterThan(0);
    },
    TIMEOUT,
  );
});
