/**
 * Static GLB prop placements, colliders, keep-out zones and NPC paths.
 * Pure data and math: no DOM, no WebGL. Coordinates are world metres in the
 * same frame as COLLIDERS in WorldCanvas.tsx. A prop's front faces local +Z.
 */

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type PropModel =
  | "prop_oven.glb"
  | "prop_kitchen_cabinet.glb"
  | "prop_upper_cabinet.glb"
  | "prop_sink.glb"
  | "prop_drawer.glb"
  | "prop_trashcan.glb"
  | "prop_streetlight.glb"
  | "prop_door.glb"
  | "prop_table.glb"
  | "coffeeMug.glb";

export interface NativeDims {
  readonly w: number;
  readonly h: number;
  readonly d: number;
}

/** Native (unscaled) world-space bbox sizes, measured from GLB accessor min/max with node TRS applied. */
export const GLB_NATIVE_DIMS: Readonly<Record<PropModel, NativeDims>> = {
  "prop_oven.glb": { w: 1.011, h: 1.617, d: 1.12 },
  "prop_kitchen_cabinet.glb": { w: 1.011, h: 1.625, d: 1.12 },
  "prop_upper_cabinet.glb": { w: 1.011, h: 1.567, d: 1.071 },
  "prop_sink.glb": { w: 1.389, h: 1.447, d: 0.815 },
  "prop_drawer.glb": { w: 4.153, h: 1.577, d: 1.336 },
  "prop_trashcan.glb": { w: 1.223, h: 1.846, d: 1.223 },
  "prop_streetlight.glb": { w: 0.132, h: 1.09, d: 0.132 },
  "prop_door.glb": { w: 1.736, h: 4.188, d: 0.42 },
  "prop_table.glb": { w: 1.941, h: 1.147, d: 1.941 },
  // Raw dims, including the baked 10x1x10 base slab that the cropped loader removes.
  "coffeeMug.glb": { w: 10, h: 3.168, d: 10 },
};

export interface PropPlacement {
  readonly id: string;
  readonly model: PropModel;
  readonly url: string;
  /** Target height in metres. */
  readonly height: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  /** Name of the PROP_COLLIDERS group that must contain this footprint, or null. */
  readonly collider: ColliderGroup | null;
  readonly loader: "normalized" | "cropped";
  /** Give the `Light` material an emissive lamp head. */
  readonly emissiveLamp?: boolean;
}

export type ColliderGroup =
  | "kitchen"
  | "br_cab_a"
  | "br_cab_b"
  | "br_drawer"
  | "br_trash"
  | "store_trash";

const m = (f: string): string => `/models/${f}`;

export const STATIC_PROP_PLACEMENTS: readonly PropPlacement[] = [
  { id: "diner_cab_a", model: "prop_kitchen_cabinet.glb", url: m("prop_kitchen_cabinet.glb"), height: 0.92, x: -4.0, y: 0, z: -5.32, rotY: 0, collider: "kitchen", loader: "normalized" },
  { id: "diner_oven", model: "prop_oven.glb", url: m("prop_oven.glb"), height: 0.92, x: -3.4, y: 0, z: -5.32, rotY: 0, collider: "kitchen", loader: "normalized" },
  { id: "diner_cab_b", model: "prop_kitchen_cabinet.glb", url: m("prop_kitchen_cabinet.glb"), height: 0.92, x: -2.8, y: 0, z: -5.32, rotY: 0, collider: "kitchen", loader: "normalized" },
  { id: "diner_sink", model: "prop_sink.glb", url: m("prop_sink.glb"), height: 0.92, x: -2.02, y: 0, z: -5.38, rotY: 0, collider: "kitchen", loader: "normalized" },
  { id: "br_cab_a", model: "prop_kitchen_cabinet.glb", url: m("prop_kitchen_cabinet.glb"), height: 0.92, x: -9.6, y: 0, z: -5.32, rotY: 0, collider: "br_cab_a", loader: "normalized" },
  { id: "br_cab_b", model: "prop_kitchen_cabinet.glb", url: m("prop_kitchen_cabinet.glb"), height: 0.92, x: -7.95, y: 0, z: -5.32, rotY: 0, collider: "br_cab_b", loader: "normalized" },
  { id: "br_upper_cab", model: "prop_upper_cabinet.glb", url: m("prop_upper_cabinet.glb"), height: 0.75, x: -9.6, y: 2.0, z: -5.39, rotY: 0, collider: null, loader: "normalized" },
  { id: "br_drawer", model: "prop_drawer.glb", url: m("prop_drawer.glb"), height: 0.62, x: -11.38, y: 0, z: -3.0, rotY: Math.PI / 2, collider: "br_drawer", loader: "normalized" },
  { id: "br_door_w1", model: "prop_door.glb", url: m("prop_door.glb"), height: 2.25, x: -11.6, y: 0, z: 1.0, rotY: Math.PI / 2, collider: null, loader: "normalized" },
  { id: "br_trash", model: "prop_trashcan.glb", url: m("prop_trashcan.glb"), height: 0.7, x: -6.5, y: 0, z: -4.8, rotY: 0.2, collider: "br_trash", loader: "normalized" },
  { id: "store_trash", model: "prop_trashcan.glb", url: m("prop_trashcan.glb"), height: 0.72, x: 4.1, y: 0, z: 3.8, rotY: -0.4, collider: "store_trash", loader: "normalized" },
  { id: "ext_light_w", model: "prop_streetlight.glb", url: m("prop_streetlight.glb"), height: 4.8, x: -6.5, y: 0, z: 10.5, rotY: 0.4, collider: null, loader: "normalized", emissiveLamp: true },
  { id: "ext_light_e", model: "prop_streetlight.glb", url: m("prop_streetlight.glb"), height: 4.8, x: 6.5, y: 0, z: 10.5, rotY: -0.4, collider: null, loader: "normalized", emissiveLamp: true },
  { id: "mug_counter", model: "coffeeMug.glb", url: m("coffeeMug.glb"), height: 0.095, x: -3.55, y: 1.05, z: -2.72, rotY: 0.4, collider: null, loader: "cropped" },
  { id: "mug_breakroom", model: "coffeeMug.glb", url: m("coffeeMug.glb"), height: 0.095, x: -9.05, y: 0.785, z: -1.35, rotY: -0.6, collider: null, loader: "cropped" },
];

export const PROP_COLLIDERS: readonly BoxCollider[] = [
  { minX: -4.3, maxX: -1.56, minZ: -5.65, maxZ: -4.98 }, // kitchen (union of diner_* props)
  { minX: -9.9, maxX: -9.3, minZ: -5.65, maxZ: -4.98 }, // br_cab_a
  { minX: -8.25, maxX: -7.65, minZ: -5.65, maxZ: -4.98 }, // br_cab_b
  { minX: -11.66, maxX: -11.1, minZ: -3.83, maxZ: -2.17 }, // br_drawer
  { minX: -6.78, maxX: -6.22, minZ: -5.08, maxZ: -4.52 }, // br_trash
  { minX: 3.78, maxX: 4.42, minZ: 3.48, maxZ: 4.12 }, // store_trash
];

/** Index into PROP_COLLIDERS for each collider group. */
export const COLLIDER_INDEX: Readonly<Record<ColliderGroup, number>> = {
  kitchen: 0,
  br_cab_a: 1,
  br_cab_b: 2,
  br_drawer: 3,
  br_trash: 4,
  store_trash: 5,
};

export const KEEP_OUT_ZONES = {
  factoryDoorway: { minX: -12.1, maxX: -11.3, minZ: -1.65, maxZ: 0.45 },
  storeBreakDoor: { minX: -6.3, maxX: -5.4, minZ: -3.4, maxZ: -1.4 },
  backDoor: { minX: -9.27, maxX: -8.33, minZ: -5.71, maxZ: -4.9 },
  frontDoor: { minX: -1.25, maxX: 1.25, minZ: 4.0, maxZ: 5.3 },
  loadingGate: { minX: -23.1, maxX: -21.6, minZ: 1.6, maxZ: 4.0 },
} as const satisfies Record<string, BoxCollider>;

/** Keep in sync with the inline waypoints in animate() in WorldCanvas.tsx. */
export const NPC_PATHS: Readonly<Record<string, ReadonlyArray<readonly [number, number]>>> = {
  ray: [[-14.6, -2.4], [-11.8, -0.6], [-8.8, -4.8]],
  maya: [[-1.1, -1.75], [0.0, 5.2], [0.0, 9.8]],
  arthur: [[-6.8, -2.4], [-5.8, -2.4], [0.0, 5.2], [0.0, 9.8]],
  marcus: [[0.8, -1.3], [3.9, -2.5], [3.9, 1.2], [0.4, 2.2], [-0.4, -1.6], [0.8, -1.3]],
};

export const COOK_STAND: readonly [number, number] = [-3.4, -4.4];

/** World-space XZ AABB of a placed GLB (see design 1.1). */
export function footprintOf(p: PropPlacement): BoxCollider {
  const d = GLB_NATIVE_DIMS[p.model];
  const s = p.height / d.h;
  const hw = (d.w * s) / 2;
  const hd = (d.d * s) / 2;
  const c = Math.abs(Math.cos(p.rotY));
  const sn = Math.abs(Math.sin(p.rotY));
  const ex = hw * c + hd * sn;
  const ez = hw * sn + hd * c;
  return { minX: p.x - ex, maxX: p.x + ex, minZ: p.z - ez, maxZ: p.z + ez };
}

/** True when a player square of half-size `r` at (x, z) overlaps any collider (same test as isBlocked()). */
export function blockedByAny(
  colliders: readonly BoxCollider[],
  x: number,
  z: number,
  r: number
): boolean {
  for (const c of colliders) {
    if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
  }
  return false;
}
