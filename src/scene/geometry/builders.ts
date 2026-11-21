import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  NearestFilter,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BEACON_AT, COLORS, type Vec3 } from '../look';
import { PART_ORDER, WITNESS_PARTS } from '../witness-parts';
import type { Witness } from '../model';

/**
 * Primitives only: no human figure or body part, no foreign object or jam point, no text, sprite,
 * canvas texture or signage (3.3, 3.4, 3.6). Every function returns plain three geometry.
 */

/** Names of the merged draw groups, rows 1-21 of the design's scene-graph table. */
export const GEOMETRY_GROUPS = [
  'floor',
  'walls',
  'ceiling',
  'tubes',
  'conveyor',
  'belt',
  'encoder',
  'motor',
  'bearing',
  'drive',
  'booth',
  'plc',
  'desk',
  'clipboard',
  'clipboardInk',
  'wallNote',
  'noteInk',
  'beaconLamp',
  'beaconCones',
] as const;
export type GeometryGroup = (typeof GEOMETRY_GROUPS)[number];

function box(size: Vec3, at: Vec3): BufferGeometry {
  const g = new BoxGeometry(size[0], size[1], size[2]);
  g.translate(at[0], at[1], at[2]);
  return g;
}

/** Cylinder whose axis runs along z. */
function cylZ(
  radius: number,
  length: number,
  segments: number,
  at: Vec3,
): BufferGeometry {
  const g = new CylinderGeometry(radius, radius, length, segments, 1);
  g.rotateX(Math.PI / 2);
  g.translate(at[0], at[1], at[2]);
  return g;
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

function floor(): BufferGeometry {
  const g = new PlaneGeometry(16, 12);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, -1);
  return g;
}

function walls(): BufferGeometry {
  const back = new PlaneGeometry(16, 6);
  back.translate(0, 3, -7);
  const left = new PlaneGeometry(12, 6);
  left.rotateY(Math.PI / 2);
  left.translate(-8, 3, -1);
  const right = new PlaneGeometry(12, 6);
  right.rotateY(-Math.PI / 2);
  right.translate(8, 3, -1);
  return merge([back, left, right]);
}

function ceiling(): BufferGeometry {
  return merge([
    box([16, 0.2, 0.25], [0, 4.8, -2]),
    box([16, 0.2, 0.25], [0, 4.8, 2]),
    box([0.25, 0.2, 12], [-4, 4.8, -1]),
    box([0.25, 0.2, 12], [4, 4.8, -1]),
    box([1.4, 0.12, 0.3], [-2, 4.3, 0]),
    box([1.4, 0.12, 0.3], [1.5, 4.3, 0]),
  ]);
}

function tubes(): BufferGeometry {
  return merge([
    box([1.2, 0.05, 0.12], [-2, 4.2, 0]),
    box([1.2, 0.05, 0.12], [1.5, 4.2, 0]),
  ]);
}

/** Belt top at y 0.9, spanning x -4..2 and z -0.3..0.5. */
function conveyor(): BufferGeometry {
  const parts: BufferGeometry[] = [
    // side rails
    box([6.2, 0.12, 0.05], [-1, 0.72, -0.36]),
    box([6.2, 0.12, 0.05], [-1, 0.72, 0.56]),
    // guide rail along the front edge and four brackets
    box([5.6, 0.04, 0.03], [-1, 1.02, 0.64]),
    box([0.03, 0.16, 0.08], [-3, 0.92, 0.6]),
    box([0.03, 0.16, 0.08], [-1.8, 0.92, 0.6]),
    box([0.03, 0.16, 0.08], [-0.6, 0.92, 0.6]),
    box([0.03, 0.16, 0.08], [0.6, 0.92, 0.6]),
  ];
  // six legs
  for (const x of [-3.5, -0.5, 1.6]) {
    parts.push(box([0.06, 0.66, 0.06], [x, 0.33, -0.36]));
    parts.push(box([0.06, 0.66, 0.06], [x, 0.33, 0.56]));
  }
  // head and tail rollers, drive shaft to the motor
  parts.push(cylZ(0.08, 0.9, 8, [2.0, 0.85, 0.1]));
  parts.push(cylZ(0.08, 0.9, 8, [-4.0, 0.85, 0.1]));
  parts.push(cylZ(0.04, 0.6, 6, [2.0, 0.85, -0.62]));
  return merge(parts);
}

function belt(): BufferGeometry {
  return box([6, 0.1, 0.8], [-1, 0.85, 0.1]);
}

/** Wheel on the belt's front rail with an arm across it, so the rotation shows. */
function encoder(): BufferGeometry {
  return merge([
    cylZ(0.12, 0.04, 12, [-3.7, 0.83, 0.58]),
    box([0.22, 0.03, 0.06], [-3.7, 0.83, 0.58]),
  ]);
}

function motor(): BufferGeometry {
  return merge([
    cylZ(0.32, 0.9, 12, [2.0, 0.9, -1.4]),
    cylZ(0.26, 0.1, 12, [2.0, 0.9, -1.9]),
    box([0.7, 0.12, 0.7], [2.0, 0.55, -1.4]),
    box([0.25, 0.2, 0.25], [2.0, 1.26, -1.4]),
  ]);
}

function bearing(): BufferGeometry {
  return merge([
    cylZ(0.2, 0.4, 10, [2.0, 0.9, -0.65]),
    box([0.5, 0.3, 0.4], [2.0, 0.75, -0.65]),
  ]);
}

function drive(): BufferGeometry {
  return merge([
    box([0.6, 1.4, 0.4], [3.1, 0.7, -1.4]),
    box([0.5, 1.2, 0.02], [3.1, 0.7, -1.19]),
    box([0.4, 0.08, 0.02], [3.1, 1.2, -1.18]),
    box([0.06, 0.06, 0.02], [3.3, 0.5, -1.18]),
  ]);
}

/** Open front window and open left side: the PLC cabinet and desk stay visible from the camera. */
function booth(): BufferGeometry {
  return merge([
    box([3.5, 0.15, 3], [5.25, 0.075, -4.5]),
    box([3.5, 2.5, 0.1], [5.25, 1.25, -5.95]),
    box([0.1, 2.5, 3], [6.95, 1.25, -4.5]),
    box([3.7, 0.1, 3.2], [5.25, 2.55, -4.5]),
    box([0.6, 2.4, 0.1], [3.8, 1.2, -3.05]),
    box([0.6, 2.4, 0.1], [6.7, 1.2, -3.05]),
    box([2.3, 0.35, 0.1], [5.25, 0.325, -3.05]),
    box([2.3, 0.2, 0.1], [5.25, 2.4, -3.05]),
    box([0.3, 0.15, 0.3], [5.2, 2.7, -4.5]),
  ]);
}

function plc(): BufferGeometry {
  return merge([
    box([0.8, 1.7, 0.6], [4.2, 1.0, -5.6]),
    box([0.7, 1.5, 0.02], [4.2, 1.0, -5.29]),
    box([0.08, 0.08, 0.02], [4.0, 1.6, -5.28]),
    box([0.08, 0.08, 0.02], [4.2, 1.6, -5.28]),
    box([0.04, 0.3, 0.03], [4.5, 1.0, -5.27]),
  ]);
}

function desk(): BufferGeometry {
  const parts: BufferGeometry[] = [box([1.6, 0.05, 0.8], [5.4, 0.775, -3.95])];
  for (const x of [4.65, 6.15]) {
    for (const z of [-4.3, -3.6]) {
      parts.push(box([0.06, 0.62, 0.06], [x, 0.46, z]));
    }
  }
  return merge(parts);
}

/** Stands upright on the desk, facing the camera: a flat board would be foreshortened to a few pixels. */
function clipboard(): BufferGeometry {
  return merge([
    box([0.45, 0.45, 0.03], [5.4, 1.025, -3.9]),
    box([0.14, 0.05, 0.05], [5.4, 1.26, -3.9]),
  ]);
}

function clipboardInk(): BufferGeometry {
  return merge([
    box([0.32, 0.04, 0.01], [5.4, 1.15, -3.88]),
    box([0.32, 0.04, 0.01], [5.4, 1.03, -3.88]),
    box([0.22, 0.04, 0.01], [5.35, 0.91, -3.88]),
  ]);
}

function wallNote(): BufferGeometry {
  return box([0.4, 0.5, 0.03], [3.8, 1.6, -2.985]);
}

function noteInk(): BufferGeometry {
  return merge([
    box([0.28, 0.04, 0.01], [3.8, 1.72, -2.965]),
    box([0.28, 0.04, 0.01], [3.8, 1.6, -2.965]),
    box([0.2, 0.04, 0.01], [3.76, 1.48, -2.965]),
  ]);
}

/** Lamp only; the base is part of the booth group. Origin at the lamp so it can sit at BEACON_AT. */
function beaconLamp(): BufferGeometry {
  const g = new CylinderGeometry(0.14, 0.14, 0.24, 8, 1);
  return g;
}

/** Two opposed open cones with their apex at the lamp, pointing along +x and -x. */
function beaconCones(): BufferGeometry {
  const one = (flip: boolean): BufferGeometry => {
    const c = new ConeGeometry(0.6, 3, 12, 1, true);
    c.rotateZ(Math.PI / 2);
    c.translate(1.5, 0, 0);
    if (flip) c.rotateY(Math.PI);
    return c;
  };
  return merge([one(false), one(true)]);
}

const BUILDERS: Record<GeometryGroup, () => BufferGeometry> = {
  floor,
  walls,
  ceiling,
  tubes,
  conveyor,
  belt,
  encoder,
  motor,
  bearing,
  drive,
  booth,
  plc,
  desk,
  clipboard,
  clipboardInk,
  wallNote,
  noteInk,
  beaconLamp,
  beaconCones,
};

export interface SceneGeometries {
  groups: Record<GeometryGroup, BufferGeometry>;
  /** One box per witness, sized from WITNESS_PARTS. */
  proxies: Record<Witness, BufferGeometry>;
  /** Unit box for the focus outline; scaled per part. */
  outlineBox: BufferGeometry;
  /** Downward pyramid for the selected marker. */
  marker: BufferGeometry;
}

export function buildGeometries(): SceneGeometries {
  const groups = {} as Record<GeometryGroup, BufferGeometry>;
  for (const name of GEOMETRY_GROUPS) groups[name] = BUILDERS[name]();
  const proxies = {} as Record<Witness, BufferGeometry>;
  for (const w of PART_ORDER) {
    const { size } = WITNESS_PARTS[w].hitBox;
    proxies[w] = new BoxGeometry(size[0], size[1], size[2]);
  }
  const marker = new ConeGeometry(0.16, 0.34, 4, 1);
  marker.rotateX(Math.PI);
  return { groups, proxies, outlineBox: new BoxGeometry(1, 1, 1), marker };
}

/** Lamp position, re-exported so the beacon group origin and its light agree. */
export const BEACON_LAMP_AT: Vec3 = [BEACON_AT[0], BEACON_AT[1] + 0.05, BEACON_AT[2]];

/** 8x1 stripe: four light then four dark texels, nearest filtering, no mipmaps (8.4). */
export function buildBeltTexture(): DataTexture {
  const light = hexBytes(COLORS.beltLight);
  const dark = hexBytes(COLORS.beltDark);
  const data = new Uint8Array(8 * 4);
  for (let i = 0; i < 8; i += 1) {
    const c = i < 4 ? light : dark;
    data.set([c[0], c[1], c[2], 255], i * 4);
  }
  const tex = new DataTexture(data, 8, 1, RGBAFormat, UnsignedByteType);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  // 6 m of belt at a 0.5 m pitch.
  tex.repeat.set(12, 1);
  tex.needsUpdate = true;
  return tex;
}

function hexBytes(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}
