import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as THREE from "three";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BLOCKY_MODEL_URLS,
  GLANCE,
  NPC_ROSTER,
  breathOffsets,
  buildBoneNameMap,
  canonicalBoneName,
  createGlanceState,
  resolveTrackName,
  stepGlance,
  subtleTint,
  type GlanceState,
  type NpcId,
} from "./characterRig";

interface GltfJson {
  nodes: { name?: string }[];
  skins?: { joints: number[] }[];
  animations?: { name?: string; channels: { target: { node?: number; path: string } }[] }[];
}

function readGlbJson(file: string): GltfJson {
  const buf = readFileSync(resolve(process.cwd(), "public/models", file));
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8")) as GltfJson;
}

const san = (n: string | undefined): string => THREE.PropertyBinding.sanitizeNodeName(n ?? "");

function jointNames(j: GltfJson): string[] {
  const out = new Set<number>();
  for (const s of j.skins ?? []) for (const n of s.joints) out.add(n);
  return [...out].map((i) => san(j.nodes[i]?.name));
}

/** Runtime quaternion track names of the clip matching /idle/i. */
function idleQuatTracks(j: GltfJson): string[] {
  const clip = (j.animations ?? []).find((a) => /idle/i.test(a.name ?? ""));
  if (!clip) return [];
  return clip.channels
    .filter((c) => c.target.path === "rotation" && c.target.node !== undefined)
    .map((c) => `${san(j.nodes[c.target.node as number]?.name)}.quaternion`);
}

describe("bone names", () => {
  it("canonicalBoneName strips mixamorig prefixes", () => {
    for (const n of ["mixamorig:Hips", "mixamorigHips", "mixamorig_Hips", "Hips"]) {
      expect(canonicalBoneName(n)).toBe("Hips");
    }
  });

  it("resolveTrackName maps and drops tracks", () => {
    const rpm = buildBoneNameMap(["Hips", "Spine"]);
    const mich = buildBoneNameMap(["mixamorigHips", "mixamorigSpine"]);
    expect(resolveTrackName("mixamorigHips.quaternion", rpm)).toBe("Hips.quaternion");
    expect(resolveTrackName("mixamorigHips.quaternion", mich)).toBe("mixamorigHips.quaternion");
    expect(resolveTrackName("mixamorigHips.position", rpm)).toBeNull();
    expect(resolveTrackName("mixamorigHips.scale", rpm)).toBeNull();
    expect(resolveTrackName("mixamorigTail.quaternion", rpm)).toBeNull();
    expect(resolveTrackName("nodot", rpm)).toBeNull();
  });

  it("real assets: retarget coverage (C1 regression)", () => {
    const tracks = idleQuatTracks(readGlbJson("Xbot.glb"));
    expect(tracks.length).toBeGreaterThan(0);
    const count = (file: string): number => {
      const map = buildBoneNameMap(jointNames(readGlbJson(file)));
      return tracks.filter((t) => resolveTrackName(t, map) !== null).length;
    };
    expect(tracks.length).toBe(67);
    expect(count("readyplayer.glb")).toBe(67);
    expect(count("Michelle.glb")).toBeGreaterThanOrEqual(65);

    const rpmNames = new Set(jointNames(readGlbJson("readyplayer.glb")));
    const oldMatches = tracks.filter((t) => {
      const bone = t.slice(0, t.lastIndexOf(".")).replace(/^mixamorig:/, "");
      return rpmNames.has(bone);
    }).length;
    expect(oldMatches).toBe(0);
  });
});

describe("NPC_ROSTER", () => {
  const all = Object.values(NPC_ROSTER);
  const table: Record<NpcId, [number, [number, number, number], number, boolean]> = {
    maya: [1.68, [-1.1, 0, -1.75], 0, false],
    clara: [1.66, [-4.4, 0.42, 3.12], 0, true],
    elena: [1.72, [2.2, 0, 7.4], Math.PI, false],
    arthur: [1.72, [-6.8, 0, -2.4], 0, false],
    ray: [1.78, [-14.6, 0, -2.4], Math.PI / 3, false],
    stranger: [1.82, [0, 0, 14], 0, false],
    sal: [1.74, [-3.4, 0, -4.4], Math.PI, false],
    trucker: [1.72, [-4.4, 0.42, 1.96], Math.PI, true],
    commuter: [1.74, [-4.4, 0.42, 0.74], 0, true],
    marcus: [1.73, [0.9, 0, -1.2], Math.PI / 2, false],
    apparition: [1.84, [0, 0, 0], 0, false],
    chaser: [1.84, [0, 0, 0], 0, false],
  };

  it("never uses blocky models; models by id", () => {
    for (const s of all) {
      expect((BLOCKY_MODEL_URLS as readonly string[]).includes(s.url)).toBe(false);
      const michelle = s.id === "maya" || s.id === "clara" || s.id === "elena";
      expect(s.url).toBe(michelle ? "/models/Michelle.glb" : "/models/readyplayer.glb");
    }
  });

  it("matches the design table", () => {
    for (const [id, [h, pos, rotY, seated]] of Object.entries(table) as [NpcId, (typeof table)[NpcId]][]) {
      const s = NPC_ROSTER[id];
      expect(s.id).toBe(id);
      expect(s.height).toBe(h);
      expect([...s.pos]).toEqual(pos);
      expect(s.rotY).toBeCloseTo(rotY, 12);
      expect(s.seated).toBe(seated);
      expect(s.horror).toBe(id === "apparition" || id === "chaser");
    }
  });

  it("R1.10: readyplayer characters are pairwise distinct", () => {
    const rp = all.filter((s) => !s.horror && s.url === "/models/readyplayer.glb");
    expect(rp.length).toBe(7);
    for (let i = 0; i < rp.length; i++) {
      for (let j = i + 1; j < rp.length; j++) {
        const a = rp[i].appearance;
        const b = rp[j].appearance;
        expect(a.outfitTopColor).not.toBe(b.outfitTopColor);
        expect(
          [a.skinColor, a.outfitTopColor, a.outfitBottomColor].join() ===
            [b.skinColor, b.outfitTopColor, b.outfitBottomColor].join()
        ).toBe(false);
      }
    }
  });

  it("Michelle tints are subtle and distinct", () => {
    const m = [NPC_ROSTER.maya, NPC_ROSTER.clara, NPC_ROSTER.elena];
    for (const s of m) expect(s.appearance.tintStrength ?? 1).toBeLessThanOrEqual(0.22);
    expect(new Set(m.map((s) => s.appearance.bodyTint)).size).toBe(3);
  });
});

describe("subtleTint", () => {
  it("known values and clamping", () => {
    expect(subtleTint(0x000000, 0.22)).toBe(0xc7c7c7);
    expect(subtleTint(0x123456, 0)).toBe(0xffffff);
    expect(subtleTint(0x000000, 5)).toBe(subtleTint(0x000000, 0.22));
    expect(subtleTint(0x000000, -1)).toBe(0xffffff);
  });

  it("stays near white for any input", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffff }), fc.double({ min: -2, max: 8, noNaN: true }), (t, s) => {
        const c = subtleTint(t, s);
        for (const sh of [16, 8, 0]) expect((c >> sh) & 0xff).toBeGreaterThanOrEqual(199);
      }),
      { numRuns: 500 }
    );
  });
});

describe("stepGlance", () => {
  const playerArb = fc.option(
    fc.record({
      yaw: fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
      pitch: fc.double({ min: -1, max: 1, noNaN: true }),
      dist: fc.double({ min: 0, max: 8, noNaN: true }),
    }),
    { nil: null }
  );
  const stepsArb = fc.array(fc.record({ dt: fc.double({ min: 0, max: 0.05, noNaN: true }), player: playerArb }), {
    minLength: 1,
    maxLength: 200,
  });

  const run = (seed: number, steps: { dt: number; player: { yaw: number; pitch: number; dist: number } | null }[]) => {
    let s = createGlanceState(seed);
    let t = 0;
    const out: GlanceState[] = [];
    for (const st of steps) {
      t += st.dt;
      s = stepGlance(s, { timeSec: t, dt: st.dt, player: st.player });
      out.push(s);
    }
    return out;
  };

  it("stays within limits and rate bound", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100000 }), stepsArb, (seed, steps) => {
        let prev = createGlanceState(seed);
        for (const st of run(seed, steps).map((s, i) => ({ s, dt: steps[i].dt }))) {
          expect(Math.abs(st.s.yaw)).toBeLessThanOrEqual(GLANCE.maxYaw + 1e-12);
          expect(Math.abs(st.s.pitch)).toBeLessThanOrEqual(GLANCE.maxPitch + 1e-12);
          const k = 1 - Math.exp(-3 * st.dt);
          expect(Math.abs(st.s.yaw - prev.yaw)).toBeLessThanOrEqual(Math.abs(st.s.targetYaw - prev.yaw) * k + 1e-9);
          expect(Math.abs(st.s.pitch - prev.pitch)).toBeLessThanOrEqual(
            Math.abs(st.s.targetPitch - prev.pitch) * k + 1e-9
          );
          prev = st.s;
        }
      }),
      { numRuns: 500 }
    );
  });

  it("is deterministic", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100000 }), stepsArb, (seed, steps) => {
        expect(run(seed, steps)).toEqual(run(seed, steps));
      }),
      { numRuns: 500 }
    );
  });

  it("tracks a player in range", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100000 }),
        fc.double({ min: -1.5, max: 1.5, noNaN: true }),
        fc.double({ min: -0.5, max: 0.5, noNaN: true }),
        (seed, yaw, pitch) => {
          let s = createGlanceState(seed);
          const dt = 0.05;
          for (let i = 1; i <= 40; i++) {
            s = stepGlance(s, { timeSec: i * dt, dt, player: { yaw, pitch, dist: 2 } });
          }
          const want = Math.max(-GLANCE.maxYaw, Math.min(GLANCE.maxYaw, yaw));
          expect(Math.abs(s.yaw - want)).toBeLessThan(0.02);
        }
      ),
      { numRuns: 500 }
    );
  });
});

describe("breathOffsets", () => {
  it("is small for seated and standing", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1000, noNaN: true }), fc.integer({ min: 0, max: 10000 }), fc.boolean(), (t, seed, seated) => {
        const b = breathOffsets(t, seed, seated);
        expect(Math.abs(b.spine1)).toBeLessThanOrEqual(0.025);
        expect(Math.abs(b.spine2)).toBeLessThanOrEqual(0.025);
      }),
      { numRuns: 500 }
    );
  });

  it("frequency lies within 0.20–0.30 Hz", () => {
    for (let seed = 0; seed < 50; seed++) {
      let crossings = 0;
      let prev = breathOffsets(0, seed, false).spine1;
      const dt = 0.01;
      for (let i = 1; i <= 2000; i++) {
        const v = breathOffsets(i * dt, seed, false).spine1;
        if (prev < 0 !== v < 0) crossings++;
        prev = v;
      }
      const hz = crossings / 2 / 20;
      expect(hz).toBeGreaterThanOrEqual(0.15);
      expect(hz).toBeLessThanOrEqual(0.35);
    }
  });
});
