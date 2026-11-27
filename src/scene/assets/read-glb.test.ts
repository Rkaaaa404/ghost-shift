import { readFileSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { readGlbJson } from '../test-support/glb-json';
import { readGlb } from './read-glb';

const FIXTURE = new URL('./fixtures/probe-cube.glb', import.meta.url);

function fixtureBytes(): ArrayBuffer {
  const bytes = readFileSync(FIXTURE);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

/** Vertex indices of each triangle, indexed or not. */
function triangles(geometry: BufferGeometry): number[][] {
  const index = geometry.index;
  const count = index ? index.count : geometry.getAttribute('position').count;
  const at = (i: number): number => (index ? index.getX(i) : i);
  const out: number[][] = [];
  for (let t = 0; t + 2 < count; t += 3) out.push([at(t), at(t + 1), at(t + 2)]);
  return out;
}

describe('readGlb (probe-cube fixture, Node)', () => {
  it('parses one top-level mesh named probe at translation (1, 2, 3)', async () => {
    const scene = await readGlb(fixtureBytes());
    expect(scene.children).toHaveLength(1);
    const mesh = scene.children[0];
    expect(mesh).toBeInstanceOf(Mesh);
    expect(mesh?.name).toBe('probe');
    expect(mesh?.position.toArray()).toEqual([1, 2, 3]);
  });

  it('keeps 24 flat-shaded vertices, colours, and UVs', async () => {
    const scene = await readGlb(fixtureBytes());
    const geometry = (scene.children[0] as Mesh).geometry;

    expect(geometry.getAttribute('position').count).toBe(24);
    expect(geometry.getAttribute('uv')).toBeDefined();

    const color = geometry.getAttribute('color');
    expect(color).toBeDefined();
    // Blender 5.3 writes COLOR_0 as normalised UNSIGNED_SHORT; read it with getX/Y/Z.
    expect(color.normalized).toBe(true);

    const normal = geometry.getAttribute('normal');
    for (const tri of triangles(geometry)) {
      const first = [normal.getX(tri[0]!), normal.getY(tri[0]!), normal.getZ(tri[0]!)];
      for (const v of tri.slice(1)) {
        expect([normal.getX(v), normal.getY(v), normal.getZ(v)]).toEqual(first);
      }
    }
  });

  it('writes no images, materials or textures into the JSON chunk', () => {
    const json = readGlbJson(fixtureBytes());
    expect(json.images).toBeUndefined();
    expect(json.materials).toBeUndefined();
    expect(json.textures).toBeUndefined();
  });
});
