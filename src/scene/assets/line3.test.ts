import { readFileSync } from 'node:fs';
import {
  BoxGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
} from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GEOMETRY_GROUPS, VERTEX_COLOR_GROUPS } from './groups';
import { extractParts, parseLine3 } from './line3';

const GLB_FILE = new URL('../../../public/models/line3.glb', import.meta.url);
const ABSOLUTE_URL = 'http://localhost/models/line3.glb';

function glbBytes(): ArrayBuffer {
  const bytes = readFileSync(GLB_FILE);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

/** A root with one valid mesh per group, shaped like the exported file. */
function syntheticRoot(): Group {
  const root = new Group();
  for (const name of GEOMETRY_GROUPS) {
    const geometry = new BoxGeometry(1, 1, 1);
    if ((VERTEX_COLOR_GROUPS as readonly string[]).includes(name)) {
      const count = geometry.getAttribute('position').count;
      geometry.setAttribute('color', new Float32BufferAttribute(new Array(count * 3).fill(0.5), 3));
    }
    const mesh = new Mesh(geometry);
    mesh.name = name;
    root.add(mesh);
  }
  return root;
}

function meshNamed(root: Group, name: string): Mesh {
  const found = root.children.find((c) => c.name === name);
  if (!(found instanceof Mesh)) throw new Error(`fixture has no mesh ${name}`);
  return found;
}

describe('parseLine3 on the committed file', () => {
  it('returns one part per group with the group names', async () => {
    const parts = await parseLine3(glbBytes());
    expect(Object.keys(parts).sort()).toEqual([...GEOMETRY_GROUPS].sort());
  });

  it('gives belt a UV attribute and every colour group a 3-component colour', async () => {
    const parts = await parseLine3(glbBytes());
    expect(parts.belt.geometry.getAttribute('uv')).toBeDefined();
    for (const name of VERTEX_COLOR_GROUPS) {
      expect(parts[name].geometry.getAttribute('color').itemSize, name).toBe(3);
    }
  });
});

describe('extractParts validation (requirement 6.3)', () => {
  it('accepts the synthetic root and reads each origin from its position', () => {
    const root = syntheticRoot();
    meshNamed(root, 'encoder').position.set(-3.7, 0.83, 0.58);
    const parts = extractParts(root);
    expect(parts.encoder.origin).toEqual([-3.7, 0.83, 0.58]);
  });

  it('rejects a missing group', () => {
    const root = syntheticRoot();
    root.remove(meshNamed(root, 'floor'));
    expect(() => extractParts(root)).toThrow(/missing group "floor"/);
  });

  it('rejects a duplicate group', () => {
    const root = syntheticRoot();
    root.add(meshNamed(root, 'walls').clone());
    expect(() => extractParts(root)).toThrow(/duplicate group "walls"/);
  });

  it('rejects an unexpected mesh', () => {
    const root = syntheticRoot();
    const extra = new Mesh(new BoxGeometry(1, 1, 1));
    extra.name = 'ghost';
    root.add(extra);
    expect(() => extractParts(root)).toThrow(/unexpected mesh "ghost"/);
  });

  it('rejects a child that is not a mesh', () => {
    const root = syntheticRoot();
    root.remove(meshNamed(root, 'floor'));
    const notMesh = new Group();
    notMesh.name = 'floor';
    root.add(notMesh);
    expect(() => extractParts(root)).toThrow(/"floor" is not a mesh/);
  });

  it('rejects a nested child', () => {
    const root = syntheticRoot();
    meshNamed(root, 'tubes').add(new Mesh());
    expect(() => extractParts(root)).toThrow(/"tubes" has child nodes/);
  });

  it('rejects a rotated node', () => {
    const root = syntheticRoot();
    meshNamed(root, 'drive').rotateY(0.5);
    expect(() => extractParts(root)).toThrow(/"drive" has a rotation/);
  });

  it('rejects a node that is not unit scale', () => {
    const root = syntheticRoot();
    meshNamed(root, 'motor').scale.set(2, 1, 1);
    expect(() => extractParts(root)).toThrow(/"motor" is not unit scale/);
  });

  it('rejects a group without normals', () => {
    const root = syntheticRoot();
    meshNamed(root, 'bearing').geometry.deleteAttribute('normal');
    expect(() => extractParts(root)).toThrow(/"bearing" has no normals/);
  });

  it('rejects a colour group without vertex colours', () => {
    const root = syntheticRoot();
    meshNamed(root, 'motor').geometry.deleteAttribute('color');
    expect(() => extractParts(root)).toThrow(/"motor" has no vertex colours/);
  });

  it('rejects belt without UV coordinates', () => {
    const root = syntheticRoot();
    meshNamed(root, 'belt').geometry.deleteAttribute('uv');
    expect(() => extractParts(root)).toThrow(/"belt" has no UV coordinates/);
  });

  it('turns a 4-component colour into 3 components and keeps the RGB values', () => {
    const root = syntheticRoot();
    const geometry = meshNamed(root, 'clipboard').geometry;
    const count = geometry.getAttribute('position').count;
    const rgba = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) rgba.set([0.1, 0.2, 0.3, 1], i * 4);
    geometry.setAttribute('color', new Float32BufferAttribute(rgba, 4));

    const colour = extractParts(root).clipboard.geometry.getAttribute('color');
    expect(colour.itemSize).toBe(3);
    expect(colour.count).toBe(count);
    expect(colour.getX(0)).toBeCloseTo(0.1, 6);
    expect(colour.getY(0)).toBeCloseTo(0.2, 6);
    expect(colour.getZ(0)).toBeCloseTo(0.3, 6);
  });
});

describe('loadLine3 memo and fetch', () => {
  beforeEach(() => {
    // Node has no ProgressEvent. three's FileLoader builds one per streamed chunk, and a missing
    // class stalls the stream. No loader callback here reads the event, so Event is enough.
    vi.stubGlobal('ProgressEvent', Event);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetches once, shares one promise, and sets peekLine3 after success', async () => {
    vi.resetModules();
    const { loadLine3, peekLine3 } = await import('./line3');
    const fetchMock = vi.fn(async () => new Response(glbBytes()));
    vi.stubGlobal('fetch', fetchMock);

    const first = loadLine3(ABSOLUTE_URL);
    const second = loadLine3(ABSOLUTE_URL);
    expect(second).toBe(first);
    expect(peekLine3()).toBeNull();

    const parts = await first;
    expect(Object.keys(parts)).toHaveLength(GEOMETRY_GROUPS.length);
    expect(peekLine3()).toBe(parts);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('clears the memo after a failed load, so the next call fetches again', async () => {
    vi.resetModules();
    const { loadLine3, peekLine3 } = await import('./line3');
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('network down'))
      .mockImplementationOnce(async () => new Response(glbBytes()));
    vi.stubGlobal('fetch', fetchMock);

    await expect(loadLine3(ABSOLUTE_URL)).rejects.toThrow();
    expect(peekLine3()).toBeNull();

    const parts = await loadLine3(ABSOLUTE_URL);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(peekLine3()).toBe(parts);
  });
});
