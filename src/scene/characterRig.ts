/**
 * Pure character-rig helpers: bone-name retargeting, NPC roster, material tint
 * and the idle (glance + breath) math. No DOM, no WebGL.
 */

export function canonicalBoneName(name: string): string {
  return name.replace(/^mixamorig[:_]?/i, "");
}

/** canonical -> actual target bone name (first occurrence wins). */
export function buildBoneNameMap(targetBoneNames: Iterable<string>): Map<string, string> {
  const map = new Map<string, string>();
  for (const n of targetBoneNames) {
    const c = canonicalBoneName(n);
    if (c && !map.has(c)) map.set(c, n);
  }
  return map;
}

/** Returns the retargeted track name, or null when the track must be dropped. */
export function resolveTrackName(trackName: string, map: ReadonlyMap<string, string>): string | null {
  const dot = trackName.lastIndexOf(".");
  if (dot <= 0) return null;
  const prop = trackName.slice(dot);
  if (prop !== ".quaternion") return null; // never move hips/scale
  const target = map.get(canonicalBoneName(trackName.slice(0, dot)));
  return target ? `${target}${prop}` : null;
}

export type NpcId =
  | "maya" | "clara" | "elena"
  | "arthur" | "ray" | "stranger" | "sal" | "trucker" | "commuter" | "marcus"
  | "apparition" | "chaser";

export interface NpcAppearance {
  skinColor?: number;
  outfitTopColor?: number;
  outfitBottomColor?: number;
  footwearColor?: number;
  hairColor?: number;
  headwearColor?: number;
  hideHeadwear?: boolean;
  hideBeard?: boolean;
  bodyTint?: number;
  tintStrength?: number; // Michelle only
}

export interface NpcSpec {
  id: NpcId;
  url: "/models/Michelle.glb" | "/models/readyplayer.glb";
  height: number;
  pos: readonly [number, number, number];
  rotY: number;
  seated: boolean;
  horror: boolean;
  appearance: NpcAppearance;
}

export const BLOCKY_MODEL_URLS = [
  "/models/woman_casual.glb",
  "/models/woman_worker.glb",
  "/models/man_casual.glb",
  "/models/man_casual2.glb",
  "/models/man_suit.glb",
  "/models/man_worker.glb",
] as const;

const MICHELLE = "/models/Michelle.glb" as const;
const RPM = "/models/readyplayer.glb" as const;

export const NPC_ROSTER: Readonly<Record<NpcId, NpcSpec>> = {
  maya: {
    id: "maya", url: MICHELLE, height: 1.68, pos: [-1.1, 0, -1.75], rotY: 0, seated: false, horror: false,
    appearance: { bodyTint: 0xffd9c2, tintStrength: 0.16 },
  },
  clara: {
    id: "clara", url: MICHELLE, height: 1.66, pos: [-4.4, 0.42, 3.12], rotY: 0, seated: true, horror: false,
    appearance: { bodyTint: 0xc7d2fe, tintStrength: 0.2 },
  },
  elena: {
    id: "elena", url: MICHELLE, height: 1.72, pos: [2.2, 0, 7.4], rotY: Math.PI, seated: false, horror: false,
    appearance: { bodyTint: 0xfdba74, tintStrength: 0.22 },
  },
  arthur: {
    id: "arthur", url: RPM, height: 1.72, pos: [-6.8, 0, -2.4], rotY: 0, seated: false, horror: false,
    appearance: {
      skinColor: 0xe0b49a, outfitTopColor: 0x6b5b4b, outfitBottomColor: 0x3f3f46,
      headwearColor: 0x57534e, hairColor: 0xd4d4d8,
    },
  },
  ray: {
    id: "ray", url: RPM, height: 1.78, pos: [-14.6, 0, -2.4], rotY: Math.PI / 3, seated: false, horror: false,
    appearance: { skinColor: 0xd4a582, outfitTopColor: 0xd97706, outfitBottomColor: 0x1e293b },
  },
  stranger: {
    id: "stranger", url: RPM, height: 1.82, pos: [0, 0, 14], rotY: 0, seated: false, horror: false,
    appearance: {
      skinColor: 0xb8bcc2, outfitTopColor: 0x166534, outfitBottomColor: 0x1c1917,
      headwearColor: 0x18181b, hideBeard: true,
    },
  },
  sal: {
    id: "sal", url: RPM, height: 1.74, pos: [-3.4, 0, -4.4], rotY: Math.PI, seated: false, horror: false,
    appearance: {
      skinColor: 0xc68e6a, outfitTopColor: 0xf5f5f4, outfitBottomColor: 0x44403c,
      hairColor: 0x292524, hideHeadwear: true,
    },
  },
  trucker: {
    id: "trucker", url: RPM, height: 1.72, pos: [-4.4, 0.42, 1.96], rotY: Math.PI, seated: true, horror: false,
    appearance: {
      skinColor: 0xd6a283, outfitTopColor: 0x991b1b, outfitBottomColor: 0x1e3a8a,
      headwearColor: 0x78350f, hairColor: 0x57534e,
    },
  },
  commuter: {
    id: "commuter", url: RPM, height: 1.74, pos: [-4.4, 0.42, 0.74], rotY: 0, seated: true, horror: false,
    appearance: {
      skinColor: 0xdfb496, outfitTopColor: 0x365314, outfitBottomColor: 0x1f2937,
      hideBeard: true, hideHeadwear: true,
    },
  },
  marcus: {
    id: "marcus", url: RPM, height: 1.73, pos: [0.9, 0, -1.2], rotY: Math.PI / 2, seated: false, horror: false,
    appearance: {
      skinColor: 0xc28f6c, outfitTopColor: 0x1d4ed8, outfitBottomColor: 0x334155, hideHeadwear: true,
    },
  },
  apparition: {
    id: "apparition", url: RPM, height: 1.84, pos: [0, 0, 0], rotY: 0, seated: false, horror: true,
    appearance: {},
  },
  chaser: {
    id: "chaser", url: RPM, height: 1.84, pos: [0, 0, 0], rotY: 0, seated: false, horror: true,
    appearance: {},
  },
};

/** Multiply tint that never strays far from white. strength is clamped to [0, 0.22]. */
export function subtleTint(tint: number, strength: number): number {
  const s = Math.min(0.22, Math.max(0, strength));
  const ch = (shift: number): number => {
    const t = (tint >> shift) & 0xff;
    return Math.round(255 + (t - 255) * s) & 0xff;
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

export interface GlanceState {
  yaw: number;
  pitch: number;
  targetYaw: number;
  targetPitch: number;
  nextSwitchAt: number;
  switchIndex: number;
  seed: number;
}

export const GLANCE = {
  maxYaw: 0.45,
  maxPitch: 0.18,
  rate: 3.0,
  noticeDist: 3.0,
  noticeHalfAngle: (100 * Math.PI) / 180,
  wanderYaw: 0.35,
  wanderPitchUp: 0.06,
  wanderPitchDown: -0.08,
  minHold: 3.5,
  maxHold: 6.0,
} as const;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lim: number): number => Math.min(lim, Math.max(-lim, v));

export function createGlanceState(seed: number): GlanceState {
  const rnd = mulberry32(Math.imul(seed | 0, 7919) ^ 0x9e3779b9);
  return {
    yaw: 0,
    pitch: 0,
    targetYaw: 0,
    targetPitch: 0,
    nextSwitchAt: rnd() * GLANCE.minHold,
    switchIndex: 0,
    seed,
  };
}

/** player: direction to the player's head in NPC-local space, or null when unknown. */
export function stepGlance(
  s: GlanceState,
  input: { timeSec: number; dt: number; player: { yaw: number; pitch: number; dist: number } | null }
): GlanceState {
  const { timeSec, player } = input;
  const dt = Math.max(0, input.dt);
  let { targetYaw, targetPitch, nextSwitchAt, switchIndex } = s;

  if (
    player &&
    player.dist <= GLANCE.noticeDist &&
    Math.abs(player.yaw) <= GLANCE.noticeHalfAngle
  ) {
    targetYaw = clamp(player.yaw, GLANCE.maxYaw);
    targetPitch = clamp(player.pitch, GLANCE.maxPitch);
  } else if (timeSec >= nextSwitchAt) {
    const rnd = mulberry32(Math.imul(s.seed | 0, 7919) + switchIndex);
    targetYaw = (rnd() * 2 - 1) * GLANCE.wanderYaw;
    targetPitch = GLANCE.wanderPitchDown + rnd() * (GLANCE.wanderPitchUp - GLANCE.wanderPitchDown);
    nextSwitchAt = timeSec + GLANCE.minHold + rnd() * (GLANCE.maxHold - GLANCE.minHold);
    switchIndex += 1;
  }

  const k = 1 - Math.exp(-GLANCE.rate * dt);
  return {
    yaw: clamp(s.yaw + (targetYaw - s.yaw) * k, GLANCE.maxYaw),
    pitch: clamp(s.pitch + (targetPitch - s.pitch) * k, GLANCE.maxPitch),
    targetYaw,
    targetPitch,
    nextSwitchAt,
    switchIndex,
    seed: s.seed,
  };
}

/** Breath offsets in radians: spine1/spine2 pitch at 0.20–0.30 Hz (frequency chosen from seed). */
export function breathOffsets(
  timeSec: number,
  seed: number,
  seated: boolean
): { spine1: number; spine2: number } {
  const x = seed * 0.618;
  const f = 0.2 + 0.1 * (x - Math.floor(x));
  const m = seated ? 1.2 : 1;
  const w = 2 * Math.PI * f * timeSec;
  return { spine1: 0.018 * m * Math.sin(w), spine2: 0.012 * m * Math.sin(w - 0.5) };
}
