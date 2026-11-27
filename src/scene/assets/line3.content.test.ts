import { Box3, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA_PRESETS, type Vec3 } from '../look';
import { readGlbJson } from '../test-support/glb-json';
import { loadLine3FromDisk, readGlbBytes } from '../test-support/line3-disk';
import { groupBounds, intersectsBox, minDistanceTo, worldTriangles } from '../test-support/line3-stats';
import { PART_ORDER, WITNESS_PARTS } from '../witness-parts';
import { GEOMETRY_GROUPS, VERTEX_COLOR_GROUPS, WITNESS_GROUPS, type GeometryGroup } from './groups';

/** Keep_Out_Zones table (design.md). Boxes are min and max corners in metres. */
const Z_BELT = box([-4.2, 0.95, -0.35], [2.2, 1.8, 0.5]);
const Z_RAIL = box([-4.2, 0.93, 0.52], [2.2, 1.8, 0.85]);
const Z_LINE = box([-5.0, 0.05, -1.3], [3.0, 2.2, 1.5]);
const Z_WINDOW = box([4.15, 0.55, -3.2], [6.35, 2.25, -2.8]);

const RAIL_MAX_Y = 1.1;
/** Groups allowed to touch the guide-rail zone, and the line zone. */
const RAIL_GROUPS: readonly GeometryGroup[] = ['conveyor', 'encoder'];
const LINE_GROUPS: readonly GeometryGroup[] = [
  'conveyor',
  'belt',
  'encoder',
  'motor',
  'bearing',
  'drive',
  'floor',
];
/** Groups every witness hit box may overlap, besides its own groups. */
const SHARED_HIT_GROUPS: readonly GeometryGroup[] = ['floor', 'conveyor', 'booth', 'desk'];

const CLEARANCE_OTHER = 0.6;
const CLEARANCE_SHELL = 0.05;
const SHELL_GROUPS: readonly GeometryGroup[] = ['floor', 'walls'];

const parts = await loadLine3FromDisk();

function box(min: Vec3, max: Vec3): Box3 {
  return new Box3(new Vector3(...min), new Vector3(...max));
}

function others(allowed: readonly GeometryGroup[]): GeometryGroup[] {
  return GEOMETRY_GROUPS.filter((g) => !allowed.includes(g));
}

/** Triangles of a part that meet the zone, in world space. */
function trianglesIn(part: GeometryGroup, zone: Box3): Triangle[] {
  return worldTriangles(parts[part]).filter((t) => zone.intersectsTriangle(t));
}

function maxY(t: Triangle): number {
  return Math.max(t.a.y, t.b.y, t.c.y);
}

describe('GLB JSON chunk (3.5)', () => {
  const json = readGlbJson(readGlbBytes());
  const nodes = json.nodes as { name: string; mesh?: number }[];
  const meshes = json.meshes as {
    primitives: { attributes: Record<string, number>; mode?: number; material?: number }[];
  }[];

  it('carries no images, textures, materials, cameras, animations, skins or extensions', () => {
    for (const key of ['images', 'textures', 'materials', 'cameras', 'animations', 'skins', 'extensionsUsed']) {
      expect(json[key], key).toBeUndefined();
    }
  });

  it('has 19 nodes, each with one triangle primitive and no material', () => {
    expect(nodes).toHaveLength(GEOMETRY_GROUPS.length);
    for (const node of nodes) {
      const mesh = meshes[node.mesh ?? -1];
      expect(mesh, node.name).toBeDefined();
      expect(mesh?.primitives, node.name).toHaveLength(1);
      const primitive = mesh?.primitives[0];
      expect(primitive?.mode === undefined || primitive.mode === 4, node.name).toBe(true);
      expect(primitive?.material, node.name).toBeUndefined();
    }
  });

  it('writes positions and normals for all groups, COLOR_0 only for colour groups, TEXCOORD_0 only for belt', () => {
    for (const node of nodes) {
      const attributes = meshes[node.mesh ?? -1]?.primitives[0]?.attributes ?? {};
      expect(attributes.POSITION, node.name).toBeDefined();
      expect(attributes.NORMAL, node.name).toBeDefined();
      const hasColour = (VERTEX_COLOR_GROUPS as readonly string[]).includes(node.name);
      expect(attributes.COLOR_0 !== undefined, `${node.name} COLOR_0`).toBe(hasColour);
      expect(attributes.TEXCOORD_0 !== undefined, `${node.name} TEXCOORD_0`).toBe(node.name === 'belt');
    }
  });
});

describe('Keep_Out_Zones (design.md)', () => {
  it('Z_belt: no triangle of any group', () => {
    for (const group of GEOMETRY_GROUPS) {
      expect(intersectsBox(parts[group], Z_BELT), group).toBe(false);
    }
  });

  it('Z_rail: only conveyor and encoder, and their triangles there stay at or below y 1.1', () => {
    for (const group of others(RAIL_GROUPS)) {
      expect(intersectsBox(parts[group], Z_RAIL), group).toBe(false);
    }
    for (const group of RAIL_GROUPS) {
      for (const t of trianglesIn(group, Z_RAIL)) {
        expect(maxY(t), `${group} triangle in Z_rail`).toBeLessThanOrEqual(RAIL_MAX_Y);
      }
    }
  });

  it('Z_line: only conveyor, belt, encoder, motor, bearing, drive and floor', () => {
    for (const group of others(LINE_GROUPS)) {
      expect(intersectsBox(parts[group], Z_LINE), group).toBe(false);
    }
  });

  it('Z_window: no triangle of any group (the booth front stays open)', () => {
    for (const group of GEOMETRY_GROUPS) {
      expect(intersectsBox(parts[group], Z_WINDOW), group).toBe(false);
    }
  });

  it('witness hit boxes overlap only their own groups plus floor, conveyor, booth and desk', () => {
    for (const witness of PART_ORDER) {
      const { center, size } = WITNESS_PARTS[witness].hitBox;
      const hit = new Box3(
        new Vector3(center[0] - size[0] / 2, center[1] - size[1] / 2, center[2] - size[2] / 2),
        new Vector3(center[0] + size[0] / 2, center[1] + size[1] / 2, center[2] + size[2] / 2),
      );
      const allowed = [...WITNESS_GROUPS[witness], ...SHARED_HIT_GROUPS];
      for (const group of others(allowed)) {
        expect(intersectsBox(parts[group], hit), `${witness} hit box vs ${group}`).toBe(false);
      }
    }
  });
});

describe('camera clearance (design.md, Camera rows)', () => {
  for (const preset of ['investigation', 'cold-open'] as const) {
    const camera = new Vector3(...CAMERA_PRESETS[preset].position);

    it(`${preset}: keeps 0.6 m from every non-shell group and 0.05 m from floor and walls`, () => {
      for (const group of GEOMETRY_GROUPS) {
        const limit = SHELL_GROUPS.includes(group) ? CLEARANCE_SHELL : CLEARANCE_OTHER;
        expect(minDistanceTo(parts[group], camera), `${preset} to ${group}`).toBeGreaterThanOrEqual(limit);
      }
    });

    it(`${preset}: the right wall stays flat for z above 1 (no wall vertex with x in (7.0, 7.99))`, () => {
      const wall = parts.walls.geometry.getAttribute('position');
      const [ox, , oz] = parts.walls.origin;
      let relief = 0;
      for (let i = 0; i < wall.count; i += 1) {
        const x = wall.getX(i) + ox;
        const z = wall.getZ(i) + oz;
        if (x > 7.0 && x < 7.99 && z > 1.0) relief += 1;
      }
      expect(relief).toBe(0);
    });
  }
});

describe('belt UV and encoder pivot (design.md, Layout_Envelope)', () => {
  it('belt UV u equals (x - x_min) / (x_max - x_min) within 0.001', () => {
    const position = parts.belt.geometry.getAttribute('position');
    const uv = parts.belt.geometry.getAttribute('uv');
    let xMin = Infinity;
    let xMax = -Infinity;
    for (let i = 0; i < position.count; i += 1) {
      xMin = Math.min(xMin, position.getX(i));
      xMax = Math.max(xMax, position.getX(i));
    }
    for (let i = 0; i < position.count; i += 1) {
      const expected = (position.getX(i) - xMin) / (xMax - xMin);
      expect(Math.abs(uv.getX(i) - expected), `vertex ${i}`).toBeLessThanOrEqual(0.001);
    }
  });

  it('encoder is point-symmetric about its axis: bounds centre within 0.01 of the origin in x and y', () => {
    const centre = groupBounds(parts, ['encoder']).getCenter(new Vector3());
    const [ox, oy] = parts.encoder.origin;
    expect(Math.abs(centre.x - ox)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(centre.y - oy)).toBeLessThanOrEqual(0.01);
  });
});
