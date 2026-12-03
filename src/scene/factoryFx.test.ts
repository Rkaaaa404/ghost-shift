import { describe, expect, it } from "vitest";
import {
  MIST_BOUNDS,
  MIST_COUNT,
  beaconStateFor,
  createMistField,
  mistOpacityFor,
  stepMist,
} from "./factoryFx";
import { nextUint32 } from "../ghost/sim/prng";

describe("mist field", () => {
  it("is deterministic per seed and differs across seeds", () => {
    const a = createMistField(MIST_COUNT, 47, MIST_BOUNDS);
    const b = createMistField(MIST_COUNT, 47, MIST_BOUNDS);
    const c = createMistField(MIST_COUNT, 48, MIST_BOUNDS);
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.positions)).not.toEqual(Array.from(c.positions));
  });

  it("stays inside bounds for 10k steps with unclamped dt input", () => {
    const f = createMistField(MIST_COUNT, 47, MIST_BOUNDS);
    let s = 12345;
    const eps = 1e-5;
    let obsMinX = Infinity;
    let obsMaxX = -Infinity;
    let obsMinY = Infinity;
    let obsMaxY = -Infinity;
    let obsMinZ = Infinity;
    let obsMaxZ = -Infinity;
    for (let i = 0; i < 10_000; i++) {
      const d = nextUint32(s);
      s = d.state;
      stepMist(f, (d.value / 2 ** 32) * 0.2, i * 0.1, MIST_BOUNDS);
      for (let p = 0; p < f.count; p++) {
        const x = f.positions[p * 3];
        const y = f.positions[p * 3 + 1];
        const z = f.positions[p * 3 + 2];
        if (x < obsMinX) obsMinX = x;
        if (x > obsMaxX) obsMaxX = x;
        if (y < obsMinY) obsMinY = y;
        if (y > obsMaxY) obsMaxY = y;
        if (z < obsMinZ) obsMinZ = z;
        if (z > obsMaxZ) obsMaxZ = z;
      }
    }
    expect(obsMinX).toBeGreaterThanOrEqual(MIST_BOUNDS.minX - eps);
    expect(obsMaxX).toBeLessThanOrEqual(MIST_BOUNDS.maxX + eps);
    expect(obsMinY).toBeGreaterThanOrEqual(MIST_BOUNDS.minY - eps);
    expect(obsMaxY).toBeLessThanOrEqual(MIST_BOUNDS.maxY + eps);
    expect(obsMinZ).toBeGreaterThanOrEqual(MIST_BOUNDS.minZ - eps);
    expect(obsMaxZ).toBeLessThanOrEqual(MIST_BOUNDS.maxZ + eps);
    expect(f.count).toBe(MIST_COUNT);
  });

  it("caps count at 200", () => {
    expect(createMistField(500, 47, MIST_BOUNDS).count).toBe(200);
    expect(createMistField(-3, 47, MIST_BOUNDS).count).toBe(0);
  });

  it("drifts toward +X", () => {
    const f = createMistField(10, 47, MIST_BOUNDS);
    const before = f.positions[0];
    stepMist(f, 0.05, 0, MIST_BOUNDS);
    const after = f.positions[0];
    // either advanced in +X or wrapped to the west edge
    expect(after > before || after < before - 5).toBe(true);
  });
});

describe("beaconStateFor", () => {
  const base = {
    motorHot: false,
    blackout: false,
    breakerRestored: false,
    scadaSolved: false,
  };

  it("idle by default", () => {
    expect(beaconStateFor(base)).toEqual({
      mode: "idle",
      color: 0xf59e0b,
      revPerSec: 0.5,
      coneOpacity: 0.1,
      haloOpacity: 0.55,
      spotIntensity: 4,
    });
  });

  it("alarm when motor hot", () => {
    expect(beaconStateFor({ ...base, motorHot: true })).toEqual({
      mode: "alarm",
      color: 0xdc2626,
      revPerSec: 0.75,
      coneOpacity: 0.16,
      haloOpacity: 0.85,
      spotIntensity: 7,
    });
  });

  it("alarm during unrestored blackout, idle once restored", () => {
    expect(beaconStateFor({ ...base, blackout: true }).mode).toBe("alarm");
    expect(
      beaconStateFor({ ...base, blackout: true, breakerRestored: true }).mode,
    ).toBe("idle");
  });

  it("off when scadaSolved, taking priority over everything", () => {
    const off = {
      mode: "off",
      color: 0x451a03,
      revPerSec: 0,
      coneOpacity: 0,
      haloOpacity: 0,
      spotIntensity: 0,
    };
    expect(beaconStateFor({ ...base, scadaSolved: true })).toEqual(off);
    expect(
      beaconStateFor({
        motorHot: true,
        blackout: true,
        breakerRestored: false,
        scadaSolved: true,
      }),
    ).toEqual(off);
  });

  it("flash rate (2 cones x rev/s) is at most 1.5/s in every state", () => {
    const bools = [false, true];
    for (const motorHot of bools)
      for (const blackout of bools)
        for (const breakerRestored of bools)
          for (const scadaSolved of bools) {
            const st = beaconStateFor({
              motorHot,
              blackout,
              breakerRestored,
              scadaSolved,
            });
            expect(2 * st.revPerSec).toBeLessThanOrEqual(1.5);
          }
  });
});

describe("mistOpacityFor", () => {
  it("maps states to opacity", () => {
    expect(mistOpacityFor({ blackout: false, breakerRestored: false })).toBe(0.14);
    expect(mistOpacityFor({ blackout: true, breakerRestored: false })).toBe(0.2);
    expect(mistOpacityFor({ blackout: true, breakerRestored: true })).toBe(0.1);
    expect(mistOpacityFor({ blackout: false, breakerRestored: true })).toBe(0.1);
  });
});
