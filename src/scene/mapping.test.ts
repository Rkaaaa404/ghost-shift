import { afterEach, describe, expect, it } from 'vitest';
import { FEATURES } from './constants';
import { CAMERA_PRESETS } from './look';
import { toVisualParams } from './mapping';
import { makeModel, withRaw } from './test-support/models';

const defaults = { ...FEATURES };
afterEach(() => Object.assign(FEATURES, defaults));

describe('toVisualParams: thresholds and ranges', () => {
  it('TMP 670 gives no glow, 671 some, 1180 full', () => {
    expect(toVisualParams(withRaw({ TMP: 670 })).glow).toBe(0);
    expect(toVisualParams(withRaw({ TMP: 671 })).glow).toBeGreaterThan(0);
    expect(toVisualParams(withRaw({ TMP: 1180 })).glow).toBe(1);
  });

  it('VIB 240 gives no shake, 241 some, 1000 gives 2 px', () => {
    expect(toVisualParams(withRaw({ VIB: 240 })).shakePx).toBe(0);
    expect(toVisualParams(withRaw({ VIB: 241 })).shakePx).toBeGreaterThan(0);
    expect(toVisualParams(withRaw({ VIB: 1000 })).shakePx).toBe(2);
  });

  it('SPD 0 gives 0 and 1500 gives 3 tiles per second', () => {
    expect(toVisualParams(withRaw({ SPD: 0 })).beltUvRate).toBe(0);
    expect(toVisualParams(withRaw({ SPD: 1500 })).beltUvRate).toBe(3);
  });

  it('null and NaN readings count as 0', () => {
    const p = toVisualParams(
      withRaw({ SPD: null, TMP: Number.NaN, VIB: null }),
    );
    expect([p.beltUvRate, p.glow, p.shakePx]).toEqual([0, 0, 0]);
  });

  it('clamps the infinities', () => {
    const hi = toVisualParams(
      withRaw({
        SPD: Number.POSITIVE_INFINITY,
        TMP: Number.POSITIVE_INFINITY,
        VIB: Number.POSITIVE_INFINITY,
      }),
    );
    expect([hi.beltUvRate, hi.glow, hi.shakePx]).toEqual([3, 1, 2]);
    const lo = toVisualParams(
      withRaw({
        SPD: Number.NEGATIVE_INFINITY,
        TMP: Number.NEGATIVE_INFINITY,
        VIB: Number.NEGATIVE_INFINITY,
      }),
    );
    expect([lo.beltUvRate, lo.glow, lo.shakePx]).toEqual([0, 0, 0]);
  });
});

describe('toVisualParams: the 5.10 examples', () => {
  it('beacon is dark at 379 and lit at 380', () => {
    expect(
      toVisualParams(makeModel({ cursor: 379, beaconOn: false })).beaconLit,
    ).toBe(false);
    expect(
      toVisualParams(makeModel({ cursor: 380, beaconOn: true })).beaconLit,
    ).toBe(true);
  });

  it('lights are on at 604 and off at 605', () => {
    expect(
      toVisualParams(makeModel({ cursor: 604, lightsOn: true })).lightsOn,
    ).toBe(true);
    expect(
      toVisualParams(makeModel({ cursor: 605, lightsOn: false })).lightsOn,
    ).toBe(false);
  });

  it('SPD 1200 at 370 gives 2.4 and SPD 1100 at 371 gives 2.2', () => {
    expect(
      toVisualParams(withRaw({ SPD: 1200 }, { cursor: 370 })).beltUvRate,
    ).toBe(2.4);
    expect(
      toVisualParams(withRaw({ SPD: 1100 }, { cursor: 371 })).beltUvRate,
    ).toBe(2.2);
  });

  it('the Night Watch note is blank at 339 and written at 340', () => {
    const at = (cursor: number, silent: boolean) =>
      makeModel({
        cursor,
        witnesses: makeModel().witnesses.map((w) =>
          w.witness === 'night-watch' ? { ...w, silent } : w,
        ),
      });
    expect(toVisualParams(at(339, true)).notes.nightWatch).toBe('blank');
    expect(toVisualParams(at(340, false)).notes.nightWatch).toBe('written');
  });

  it('a missing witnesses entry is blank', () => {
    const m = makeModel({
      witnesses: makeModel().witnesses.filter(
        (w) => w.witness !== 'day-shift' && w.witness !== 'night-watch',
      ),
    });
    expect(toVisualParams(m).notes).toEqual({
      dayShift: 'blank',
      nightWatch: 'blank',
    });
  });
});

describe('toVisualParams: phase and camera', () => {
  it('the cold-open phase is not selectable and selects nothing (7.8)', () => {
    const p = toVisualParams(
      makeModel({ phase: 'cold-open', selectedWitness: 'belt' }),
    );
    expect(p.selectable).toBe(false);
    expect(p.selectedPart).toBeNull();
    expect(
      toVisualParams(makeModel({ selectedWitness: 'belt' })).selectedPart,
    ).toBe('belt');
  });

  it('uses the cold-open preset only in the cold-open phase (5.11)', () => {
    expect(toVisualParams(makeModel({ phase: 'cold-open' })).camera).toBe(
      'cold-open',
    );
    expect(toVisualParams(makeModel({ phase: 'investigation' })).camera).toBe(
      'investigation',
    );
  });

  it('uses the investigation preset in both phases when the preset is switched off', () => {
    FEATURES.coldOpenPreset = false;
    expect(toVisualParams(makeModel({ phase: 'cold-open' })).camera).toBe(
      'investigation',
    );
    expect(toVisualParams(makeModel({ phase: 'investigation' })).camera).toBe(
      'investigation',
    );
  });

  it('drift only applies to the cold-open preset', () => {
    expect(toVisualParams(makeModel({ phase: 'cold-open' })).driftM).toBe(0.25);
    expect(toVisualParams(makeModel()).driftM).toBe(0);
  });
});

describe('toVisualParams: Reduced_Motion', () => {
  it('keeps the glow and zeroes every motion field', () => {
    const p = toVisualParams(
      withRaw(
        { TMP: 1180, SPD: 1500, VIB: 1000 },
        { reducedMotion: true, beaconOn: true, phase: 'cold-open' },
      ),
    );
    expect(p.glow).toBe(1);
    expect(p.beaconLit).toBe(true);
    expect([
      p.beltUvRate,
      p.shakePx,
      p.beaconSpin,
      p.flickerDepth,
      p.driftM,
    ]).toEqual([0, 0, 0, 0, 0]);
    expect(p.animating).toBe(false);
  });

  it('animates without Reduced_Motion when something moves', () => {
    expect(toVisualParams(makeModel()).animating).toBe(true);
    expect(
      toVisualParams(withRaw({ SPD: 0 }, { lightsOn: false })).animating,
    ).toBe(false);
  });
});

describe('flicker (15.2)', () => {
  it('is on while the lights are on and motion is allowed', () => {
    expect(FEATURES.flicker).toBe(true);
    expect(toVisualParams(makeModel({ lightsOn: true })).flickerDepth).toBe(
      0.18,
    );
  });

  it('is 0 while lightsOn is false', () => {
    for (const phase of ['cold-open', 'investigation'] as const) {
      expect(
        toVisualParams(makeModel({ lightsOn: false, phase })).flickerDepth,
      ).toBe(0);
    }
  });

  it('is 0 under Reduced_Motion', () => {
    expect(
      toVisualParams(makeModel({ lightsOn: true, reducedMotion: true }))
        .flickerDepth,
    ).toBe(0);
  });

  it('is 0 when the feature is switched off', () => {
    FEATURES.flicker = false;
    expect(toVisualParams(makeModel({ lightsOn: true })).flickerDepth).toBe(0);
  });
});

describe('cold-open preset (6.2, 6.4)', () => {
  it('selects the wide cold-open preset with nothing selectable', () => {
    expect(FEATURES.coldOpenPreset).toBe(true);
    const p = toVisualParams(
      makeModel({ phase: 'cold-open', selectedWitness: 'drive' }),
    );
    expect(p.camera).toBe('cold-open');
    expect(p.selectable).toBe(false);
    expect(p.selectedPart).toBeNull();
    expect(CAMERA_PRESETS['cold-open'].fov).toBeGreaterThan(
      CAMERA_PRESETS.investigation.fov,
    );
  });

  it('adds no text: every param is a number, boolean, null or a fixed token', () => {
    const p = toVisualParams(makeModel({ phase: 'cold-open' }));
    for (const [key, value] of Object.entries(p)) {
      if (key === 'notes') {
        expect(Object.values(value as object).sort()).toEqual(
          ['written', 'written'],
        );
      } else if (key === 'camera') {
        expect(value).toBe('cold-open');
      } else {
        expect(
          typeof value === 'number' ||
            typeof value === 'boolean' ||
            value === null,
          key,
        ).toBe(true);
      }
    }
  });
});

describe('ghost flicker depth (night-atmosphere 7.3)', () => {
  it('level 0 keeps the old depth', () => {
    expect(toVisualParams(makeModel({ lightsOn: true }), 0).flickerDepth).toBe(0.18);
    expect(toVisualParams(makeModel({ lightsOn: true })).flickerDepth).toBe(0.18);
  });

  it('rises with the level and never passes 0.5', () => {
    const depths = ([0, 1, 2, 3] as const).map(
      (level) => toVisualParams(makeModel({ lightsOn: true }), level).flickerDepth,
    );
    expect(depths).toEqual([0.18, 0.26, 0.36, 0.5]);
    for (let i = 1; i < depths.length; i += 1) {
      expect(depths[i]).toBeGreaterThan(depths[i - 1] ?? 0);
    }
  });

  it('is 0 under Reduced_Motion and with the lights out at every level', () => {
    for (const level of [0, 1, 2, 3] as const) {
      expect(
        toVisualParams(makeModel({ lightsOn: true, reducedMotion: true }), level)
          .flickerDepth,
      ).toBe(0);
      expect(
        toVisualParams(makeModel({ lightsOn: false }), level).flickerDepth,
      ).toBe(0);
    }
  });

  it('keeps animating true at every level while the flicker runs', () => {
    for (const level of [0, 1, 2, 3] as const) {
      expect(toVisualParams(makeModel({ lightsOn: true }), level).animating).toBe(true);
    }
  });
});
