import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  COLLIDER_INDEX,
  COOK_STAND,
  GLB_NATIVE_DIMS,
  KEEP_OUT_ZONES,
  NPC_PATHS,
  PROP_COLLIDERS,
  STATIC_PROP_PLACEMENTS,
  blockedByAny,
  footprintOf,
  type BoxCollider,
  type PropModel,
  type PropPlacement,
} from "./propPlacements";

const PLAYER_R = 0.34;
const EPS = 1e-9;

function byId(id: string): PropPlacement {
  const p = STATIC_PROP_PLACEMENTS.find((q) => q.id === id);
  if (!p) throw new Error(`missing placement ${id}`);
  return p;
}

function intersects(a: BoxCollider, b: BoxCollider): boolean {
  return a.minX < b.maxX - EPS && a.maxX > b.minX + EPS && a.minZ < b.maxZ - EPS && a.maxZ > b.minZ + EPS;
}

function union(boxes: readonly BoxCollider[]): BoxCollider {
  return {
    minX: Math.min(...boxes.map((b) => b.minX)),
    maxX: Math.max(...boxes.map((b) => b.maxX)),
    minZ: Math.min(...boxes.map((b) => b.minZ)),
    maxZ: Math.max(...boxes.map((b) => b.maxZ)),
  };
}

function distPointToBox(x: number, z: number, b: BoxCollider): number {
  const dx = Math.max(b.minX - x, 0, x - b.maxX);
  const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
  return Math.hypot(dx, dz);
}

function distSegmentToBox(
  a: readonly [number, number],
  b: readonly [number, number],
  box: BoxCollider
): number {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const steps = Math.max(1, Math.ceil(len / 0.01));
  let best = Infinity;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    best = Math.min(best, distPointToBox(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, box));
  }
  return best;
}

const floorFootprints = STATIC_PROP_PLACEMENTS.filter((p) => p.y === 0 && p.loader === "normalized").map(
  (p) => ({ p, fp: footprintOf(p) })
);

describe("R1.1 table", () => {
  it("has unique ids and matching url/model", () => {
    const ids = new Set(STATIC_PROP_PLACEMENTS.map((p) => p.id));
    expect(ids.size).toBe(STATIC_PROP_PLACEMENTS.length);
    for (const p of STATIC_PROP_PLACEMENTS) expect(p.url).toBe(`/models/${p.model}`);
  });

  it("matches design footprints", () => {
    const fp = footprintOf(byId("diner_oven"));
    expect(fp.minX).toBeCloseTo(-3.688, 2);
    expect(fp.maxX).toBeCloseTo(-3.112, 2);
    expect(fp.minZ).toBeCloseTo(-5.639, 2);
  });
});

describe("R1.2 drawer", () => {
  it("uses the corrected placement and clears the factory doorway", () => {
    const d = byId("br_drawer");
    expect(d.height).toBe(0.62);
    expect([d.x, d.z, d.rotY]).toEqual([-11.38, -3.0, Math.PI / 2]);
    const fp = footprintOf(d);
    expect(fp.minX).toBeCloseTo(-11.643, 2);
    expect(fp.maxX).toBeCloseTo(-11.118, 2);
    expect(fp.minZ).toBeCloseTo(-3.816, 2);
    expect(fp.maxZ).toBeCloseTo(-2.184, 2);
    expect(intersects(fp, KEEP_OUT_ZONES.factoryDoorway)).toBe(false);
  });
});

describe("R1.3 diner kitchen line", () => {
  const ids = ["diner_cab_a", "diner_oven", "diner_cab_b", "diner_sink"];
  it("uses one kit scale with backs flush to the wall", () => {
    for (const id of ids) {
      const p = byId(id);
      expect(p.height).toBe(0.92);
      expect(Math.abs(footprintOf(p).minZ - -5.65)).toBeLessThanOrEqual(0.03);
    }
  });
  it("has gaps and overlaps of at most 0.06 m", () => {
    const fps = ids.map((id) => footprintOf(byId(id)));
    for (let i = 0; i + 1 < fps.length; i++) {
      expect(Math.abs(fps[i + 1].minX - fps[i].maxX)).toBeLessThanOrEqual(0.06);
    }
  });
});

describe("R1.4 / R1.5 doors and cabinets", () => {
  it("breakroom cabinets clear the back door", () => {
    for (const id of ["br_cab_a", "br_cab_b", "br_upper_cab"]) {
      expect(intersects(footprintOf(byId(id)), KEEP_OUT_ZONES.backDoor)).toBe(false);
    }
    expect(byId("br_cab_a").x).toBe(-9.6);
    expect(byId("br_cab_b").x).toBe(-7.95);
    expect(byId("br_upper_cab").x).toBe(-9.6);
  });
  it("west restroom door #1 clears the doorway jamb", () => {
    const d = byId("br_door_w1");
    expect(d.z).toBe(1.0);
    const fp = footprintOf(d);
    expect(fp.minZ).toBeCloseTo(0.534, 2);
    expect(fp.minZ).toBeGreaterThan(0.46);
  });
});

describe("R1.6 mugs", () => {
  it("uses the cropped loader at the specified spots", () => {
    const a = byId("mug_counter");
    const b = byId("mug_breakroom");
    expect(a.loader).toBe("cropped");
    expect(b.loader).toBe("cropped");
    expect([a.x, a.y, a.z]).toEqual([-3.55, 1.05, -2.72]);
    expect(a.height).toBe(0.095);
  });
});

describe("R1.7 streetlights", () => {
  it("places a second streetlight and makes both emissive", () => {
    const e = byId("ext_light_e");
    expect([e.x, e.z, e.rotY, e.height]).toEqual([6.5, 10.5, -0.4, 4.8]);
    expect(byId("ext_light_w").emissiveLamp).toBe(true);
    expect(e.emissiveLamp).toBe(true);
  });
});

describe("R1.8 colliders", () => {
  it("contain every collidable footprint with <= 0.06 m slack per side", () => {
    const groups = new Map<string, BoxCollider[]>();
    for (const p of STATIC_PROP_PLACEMENTS) {
      if (p.collider === null) continue;
      const list = groups.get(p.collider) ?? [];
      list.push(footprintOf(p));
      groups.set(p.collider, list);
    }
    expect(groups.size).toBe(PROP_COLLIDERS.length);
    for (const [name, fps] of groups) {
      const col = PROP_COLLIDERS[COLLIDER_INDEX[name as keyof typeof COLLIDER_INDEX]];
      const u = union(fps);
      expect(col.minX).toBeLessThanOrEqual(u.minX + EPS);
      expect(col.maxX).toBeGreaterThanOrEqual(u.maxX - EPS);
      expect(col.minZ).toBeLessThanOrEqual(u.minZ + EPS);
      expect(col.maxZ).toBeGreaterThanOrEqual(u.maxZ - EPS);
      expect(u.minX - col.minX).toBeLessThanOrEqual(0.06 + EPS);
      expect(col.maxX - u.maxX).toBeLessThanOrEqual(0.06 + EPS);
      expect(u.minZ - col.minZ).toBeLessThanOrEqual(0.06 + EPS);
      expect(col.maxZ - u.maxZ).toBeLessThanOrEqual(0.06 + EPS);
    }
  });
});

describe("keep-out zones", () => {
  it("no floor prop footprint intersects a keep-out zone (doors excluded from their own openings)", () => {
    for (const { p, fp } of floorFootprints) {
      for (const [name, zone] of Object.entries(KEEP_OUT_ZONES)) {
        // br_door_w1 is a wall door in the breakroom/factory wall, outside every zone.
        expect(intersects(fp, zone), `${p.id} vs ${name}`).toBe(false);
      }
    }
  });
});

describe("R1.9 / R1.11 walkability", () => {
  const free = (x: number, z: number): boolean => !blockedByAny(PROP_COLLIDERS, x, z, PLAYER_R);
  const sweep = (from: number, to: number): number[] => {
    const out: number[] = [];
    for (let i = 0; from + i * 0.1 <= to + 1e-9; i++) out.push(Number((from + i * 0.1).toFixed(3)));
    return out;
  };

  it("spawn is free", () => expect(free(-2.5, -4.3)).toBe(true));
  it("behind-counter corridor z=-4.40 is free", () => {
    for (const x of sweep(-4.4, -1.0)) expect(free(x, -4.4), `x=${x}`).toBe(true);
  });
  it("factory doorway centreline is free", () => {
    for (const x of sweep(-12.2, -10.8)) expect(free(x, -0.6), `x=${x}`).toBe(true);
  });
  it("store-breakroom doorway centreline is free", () => {
    for (const x of sweep(-6.4, -5.2)) expect(free(x, -2.4), `x=${x}`).toBe(true);
  });
  it("back-door approach and camera presets are free", () => {
    expect(free(-8.8, -4.6)).toBe(true);
    expect(free(-1.3, 2.2)).toBe(true);
    expect(free(-13.2, -0.5)).toBe(true);
  });
});

describe("R1.10 NPC clearance", () => {
  const collidable = STATIC_PROP_PLACEMENTS.filter((p) => p.collider !== null).map((p) => ({
    id: p.id,
    fp: footprintOf(p),
  }));

  it("keeps >= 0.30 m from every NPC path segment", () => {
    for (const [npc, pts] of Object.entries(NPC_PATHS)) {
      for (let i = 0; i + 1 < pts.length; i++) {
        for (const { id, fp } of collidable) {
          expect(distSegmentToBox(pts[i], pts[i + 1], fp), `${npc} seg ${i} vs ${id}`).toBeGreaterThanOrEqual(0.3);
        }
      }
    }
  });

  it("keeps >= 0.30 m from the cook stand", () => {
    for (const { id, fp } of collidable) {
      expect(distPointToBox(COOK_STAND[0], COOK_STAND[1], fp), id).toBeGreaterThanOrEqual(0.3);
    }
  });
});

// ---- R1.12: re-derive native dimensions from the GLB files ----

interface GltfNode {
  mesh?: number;
  children?: number[];
  matrix?: number[];
  translation?: [number, number, number];
  rotation?: [number, number, number, number];
  scale?: [number, number, number];
}
interface GltfAccessor {
  min?: number[];
  max?: number[];
}
interface GltfJson {
  scene?: number;
  scenes: { nodes: number[] }[];
  nodes: GltfNode[];
  meshes: { primitives: { attributes: Record<string, number> }[] }[];
  accessors: GltfAccessor[];
}

function nativeBox(file: string): THREE.Vector3 {
  const buf = readFileSync(resolve(process.cwd(), "public/models", file));
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + len).toString("utf8")) as GltfJson;
  const box = new THREE.Box3();
  const walk = (idx: number, parent: THREE.Matrix4): void => {
    const n = json.nodes[idx];
    const local = new THREE.Matrix4();
    if (n.matrix) local.fromArray(n.matrix);
    else {
      local.compose(
        new THREE.Vector3(...(n.translation ?? [0, 0, 0])),
        new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
        new THREE.Vector3(...(n.scale ?? [1, 1, 1]))
      );
    }
    const world = parent.clone().multiply(local);
    if (n.mesh !== undefined) {
      for (const prim of json.meshes[n.mesh].primitives) {
        const acc = json.accessors[prim.attributes.POSITION];
        if (!acc.min || !acc.max) continue;
        for (const x of [acc.min[0], acc.max[0]])
          for (const y of [acc.min[1], acc.max[1]])
            for (const z of [acc.min[2], acc.max[2]])
              box.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(world));
      }
    }
    for (const c of n.children ?? []) walk(c, world);
  };
  for (const root of json.scenes[json.scene ?? 0].nodes) walk(root, new THREE.Matrix4());
  return box.getSize(new THREE.Vector3());
}

describe("R1.12 GLB_NATIVE_DIMS drift", () => {
  for (const model of Object.keys(GLB_NATIVE_DIMS) as PropModel[]) {
    it(`${model} matches the GLB within 1%`, () => {
      const size = nativeBox(model);
      const d = GLB_NATIVE_DIMS[model];
      expect(Math.abs(size.x - d.w) / d.w).toBeLessThanOrEqual(0.01);
      expect(Math.abs(size.y - d.h) / d.h).toBeLessThanOrEqual(0.01);
      expect(Math.abs(size.z - d.d) / d.d).toBeLessThanOrEqual(0.01);
    });
  }
});
