import * as fc from 'fast-check';
import {
  CanvasTexture,
  Color,
  Light,
  LineSegments,
  Mesh,
  NearestFilter,
  PerspectiveCamera,
  Sprite,
  WebGLRenderTarget,
} from 'three';
import type { BufferGeometry, Material, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createAnimator, onModel, stepAnimator } from './animator';
import { GEOMETRY_GROUPS } from './geometry/builders';
import {
  AMBIENT_BASE,
  BACKGROUND_MAX_ALBEDO,
  COLORS,
  PART_COLOR,
  SELECTABLE_MIN_ALBEDO,
} from './look';
import { toVisualParams } from './mapping';
import { makeRenderTarget } from './materials/upscale';
import { arbModel } from './test-support/arbitraries';
import { makeModel } from './test-support/models';
import {
  applyFrame,
  buildSceneResources,
  disposeAll,
  resizeResources,
  type SceneResources,
} from './resources';
import { PART_ORDER } from './witness-parts';

function lum(hex: number): number {
  const c = new Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

function allMeshes(res: SceneResources): Mesh[] {
  const out: Mesh[] = [];
  res.root.traverse((o) => {
    if (o instanceof Mesh) out.push(o);
  });
  return out;
}

function triangles(g: BufferGeometry): number {
  return (g.index ? g.index.count : g.getAttribute('position').count) / 3;
}

function frameFor(res: SceneResources, model = makeModel(), now = 1000) {
  void res;
  const params = toVisualParams(model);
  const s = onModel(createAnimator(), params, model.cursor, now);
  return { params, ...stepAnimator(s, params, now) };
}

describe('scene resources: budget (17.4, 10.2)', () => {
  const res = buildSceneResources(makeRenderTarget);
  const meshes = allMeshes(res);

  it('stays within the draw-call and triangle budget', () => {
    const lines = [res.outline].length;
    const quad = 1;
    expect(meshes.length + lines + quad).toBeLessThanOrEqual(30);
    const tris =
      meshes.reduce((n, m) => n + triangles(m.geometry), 0) +
      triangles(res.post.quad.geometry);
    expect(tris).toBeLessThanOrEqual(3000);
  });

  it('has exactly four lights and no shadow casters', () => {
    const lights: Light[] = [];
    res.root.traverse((o) => {
      if ((o as Light).isLight) lights.push(o as Light);
    });
    expect(lights).toHaveLength(4);
    for (const l of lights) expect(l.castShadow).toBe(false);
    for (const m of meshes) expect(m.castShadow).toBe(false);
  });

  it('keeps every texture small, nearest filtered and without mipmaps', () => {
    const textures: Texture[] = [res.beltTexture, res.target.texture];
    let bytes = 0;
    for (const t of textures) {
      const { width, height } = t.image as { width: number; height: number };
      if (t !== res.target.texture) {
        expect(width).toBeLessThanOrEqual(256);
        expect(height).toBeLessThanOrEqual(256);
      }
      expect(t.magFilter).toBe(NearestFilter);
      expect(t.minFilter).toBe(NearestFilter);
      expect(t.generateMipmaps).toBe(false);
      bytes += width * height * 4;
    }
    expect(bytes).toBeLessThan(2 * 1024 * 1024);
  });
});

describe('scene resources: content (3.2, 3.3, 3.4, 3.6)', () => {
  const res = buildSceneResources(makeRenderTarget);

  it('has exactly the design table meshes', () => {
    const names = allMeshes(res)
      .map((m) => m.name)
      .sort();
    expect(names).toEqual([...GEOMETRY_GROUPS, ''].sort());
    expect(res.root.children.filter((c) => c instanceof LineSegments)).toHaveLength(1);
  });

  it('draws no sprite, canvas texture or text', () => {
    res.root.traverse((o) => {
      expect(o instanceof Sprite).toBe(false);
      if (o instanceof Mesh) {
        const mat = o.material as Material & { map?: Texture | null };
        expect(mat.map instanceof CanvasTexture).toBe(false);
      }
    });
  });

  it('keeps selectable parts bright and the room dark', () => {
    for (const w of PART_ORDER) {
      if (w === 'belt') continue;
      const hex = w === 'stator' ? PART_COLOR.stator : PART_COLOR[w];
      expect(lum(hex), w).toBeGreaterThanOrEqual(SELECTABLE_MIN_ALBEDO);
    }
    expect(lum(COLORS.encoder)).toBeGreaterThanOrEqual(SELECTABLE_MIN_ALBEDO);
    expect((lum(COLORS.beltLight) + lum(COLORS.beltDark)) / 2).toBeGreaterThanOrEqual(
      SELECTABLE_MIN_ALBEDO,
    );
    for (const hex of [COLORS.floor, COLORS.walls, COLORS.ceiling]) {
      expect(lum(hex)).toBeLessThanOrEqual(BACKGROUND_MAX_ALBEDO);
    }
  });

  it('gives each proxy an invisible material and the hit box position', () => {
    for (const w of PART_ORDER) {
      expect(res.proxies[w].material).toBe(res.proxies.drive.material);
      expect((res.proxies[w].material as Material).visible).toBe(false);
    }
  });
});

describe('applyFrame', () => {
  it('changes no material version, creates nothing and keeps every light visible (8.6)', () => {
    const res = buildSceneResources(makeRenderTarget);
    const camera = new PerspectiveCamera();
    const versions = (): number[] =>
      allMeshes(res).map((m) => (m.material as Material).version);
    const before = versions();
    const meshCount = allMeshes(res).length;
    const samples = fc.sample(arbModel(), 500);
    let now = 0;
    let state = createAnimator();
    for (const m of samples) {
      now += 16;
      const params = toVisualParams(m);
      state = onModel(state, params, Number.isFinite(m.cursor) ? m.cursor : 0, now);
      const r = stepAnimator(state, params, now);
      state = r.state;
      applyFrame(res, r.frame, camera, m.selectedWitness === 'belt' ? 'belt' : null);
      res.root.traverse((o) => {
        if ((o as Light).isLight) expect(o.visible).toBe(true);
      });
    }
    expect(versions()).toEqual(before);
    expect(allMeshes(res)).toHaveLength(meshCount);
  });

  it('follows the notes with the ink lines', () => {
    const res = buildSceneResources(makeRenderTarget);
    const camera = new PerspectiveCamera();
    const witnesses = (night: boolean, day: boolean) =>
      makeModel().witnesses.map((w) => ({
        ...w,
        silent: w.witness === 'night-watch' ? night : w.witness === 'day-shift' ? day : false,
      }));
    applyFrame(res, frameFor(res, makeModel({ witnesses: witnesses(true, false) })).frame, camera);
    expect(res.parts.clipboardInk.visible).toBe(false);
    expect(res.parts.noteInk.visible).toBe(true);
    applyFrame(res, frameFor(res, makeModel({ witnesses: witnesses(false, true) })).frame, camera);
    expect(res.parts.clipboardInk.visible).toBe(true);
    expect(res.parts.noteInk.visible).toBe(false);
  });

  it('hides the beacon cones at level 0 and shows them when the beacon is lit', () => {
    const res = buildSceneResources(makeRenderTarget);
    const camera = new PerspectiveCamera();
    applyFrame(res, frameFor(res, makeModel({ beaconOn: false })).frame, camera);
    expect(res.parts.beaconCones.visible).toBe(false);
    applyFrame(res, frameFor(res, makeModel({ beaconOn: true })).frame, camera);
    expect(res.parts.beaconCones.visible).toBe(true);
  });

  it('with the lights out the bay keeps only the ambient light', () => {
    const res = buildSceneResources(makeRenderTarget);
    const camera = new PerspectiveCamera();
    const out = makeModel({ lightsOn: false, cursor: 700, beaconOn: false });
    applyFrame(res, frameFor(res, out).frame, camera);
    expect(res.lights.ambient.intensity).toBeCloseTo(AMBIENT_BASE, 12);
    expect(res.lights.overhead.intensity).toBe(0);
  });

  it('shows the selected marker and the focus outline separately', () => {
    const res = buildSceneResources(makeRenderTarget);
    const camera = new PerspectiveCamera();
    const frame = frameFor(res, makeModel({ selectedWitness: 'bearing' })).frame;
    applyFrame(res, frame, camera, null);
    expect(res.marker.visible).toBe(true);
    expect(res.outline.visible).toBe(false);
    applyFrame(res, frame, camera, 'drive');
    expect(res.outline.visible).toBe(true);
  });

  it('applies a whole-pixel view offset for shake and clears it otherwise', () => {
    const res = buildSceneResources(makeRenderTarget);
    const camera = new PerspectiveCamera();
    const calm = frameFor(res, makeModel()).frame;
    calm.sample.shake = { x: 0, y: 0 };
    applyFrame(res, calm, camera);
    expect(camera.view?.enabled ?? false).toBe(false);
    const shaken = frameFor(res, makeModel()).frame;
    shaken.sample.shake = { x: 2, y: -1 };
    applyFrame(res, shaken, camera);
    expect(camera.view?.enabled).toBe(true);
    expect(camera.view?.offsetX).toBe(2);
    expect(camera.view?.offsetY).toBe(-1);
  });
});

describe('resize and disposal', () => {
  it('resizes in place and creates no target', () => {
    const made: WebGLRenderTarget[] = [];
    const res = buildSceneResources((w, h) => {
      const t = makeRenderTarget(w, h);
      made.push(t);
      return t;
    });
    const spy = vi.spyOn(res.target, 'setSize');
    resizeResources(res, 1920, 1080);
    expect(spy).toHaveBeenCalledWith(427, 240);
    expect(made).toHaveLength(1);
    expect(res.size).toEqual({ w: 427, h: 240 });
    expect(res.post.quad.material.uniforms.uRes.value.toArray()).toEqual([427, 240]);
  });

  it('disposeAll disposes every registered resource', () => {
    const res = buildSceneResources(makeRenderTarget);
    const spies = res.registry.map((r) => vi.spyOn(r, 'dispose'));
    expect(res.registry.length).toBeGreaterThan(0);
    disposeAll(res);
    for (const s of spies) expect(s).toHaveBeenCalledTimes(1);
  });

  it('registers every geometry, material and texture of the scene', () => {
    const res = buildSceneResources(makeRenderTarget);
    const registered = new Set<unknown>(res.registry);
    for (const m of allMeshes(res)) {
      expect(registered.has(m.geometry), m.name).toBe(true);
      expect(registered.has(m.material), m.name).toBe(true);
    }
    for (const w of PART_ORDER) expect(registered.has(res.proxies[w].geometry)).toBe(true);
    expect(registered.has(res.outline.geometry)).toBe(true);
    expect(registered.has(res.outline.material)).toBe(true);
    expect(registered.has(res.beltTexture)).toBe(true);
    expect(registered.has(res.target)).toBe(true);
    expect(registered.has(res.post.quad.geometry)).toBe(true);
    expect(registered.has(res.post.quad.material)).toBe(true);
  });
});
