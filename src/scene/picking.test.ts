import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import type { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA_PRESETS } from './look';
import type { Witness } from './model';
import { ndcFromOffset, outlineTarget, proxyBoxes, selectTarget } from './picking';
import { buildSceneResources } from './resources';
import { makeRenderTarget } from './materials/upscale';
import { loadLine3FromDisk } from './test-support/line3-disk';
import { PART_ORDER } from './witness-parts';

const parts = await loadLine3FromDisk();

const W = 427;
const H = 240;

function makeCamera(): PerspectiveCamera {
  const p = CAMERA_PRESETS.investigation;
  const cam = new PerspectiveCamera(p.fov, W / H, 0.1, 40);
  cam.position.set(...p.position);
  cam.lookAt(new Vector3(...p.target));
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

/** The witness whose proxy the ray at `ndc` hits first, or null. */
function pick(cam: PerspectiveCamera, ndc: { x: number; y: number }): Witness | null {
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam);
  const boxes = proxyBoxes();
  let best: Witness | null = null;
  let bestD = Infinity;
  for (const w of PART_ORDER) {
    const hit = ray.ray.intersectBox(boxes[w], new Vector3());
    if (hit) {
      const d = hit.distanceTo(ray.ray.origin);
      if (d < bestD) {
        bestD = d;
        best = w;
      }
    }
  }
  return best;
}

/** Internal pixel centres (as NDC) where `w` is the first proxy hit. */
function visiblePixels(cam: PerspectiveCamera, w: Witness): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let py = 0; py < H; py += 1) {
    for (let px = 0; px < W; px += 1) {
      const ndc = ndcFromOffset(px + 0.5, py + 0.5, W, H);
      if (pick(cam, ndc) === w) out.push(ndc);
    }
  }
  return out;
}

/** The point of `w` seen at its first visible pixel (world space). */
function visibleWorldPoint(cam: PerspectiveCamera, w: Witness): Vector3 {
  const ndc = visiblePixels(cam, w)[0];
  if (!ndc) throw new Error(`${w} has no visible pixel`);
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam);
  const hit = ray.ray.intersectBox(proxyBoxes()[w], new Vector3());
  if (!hit) throw new Error('no hit');
  return hit;
}

describe('picking', () => {
  it('maps pixel offsets to NDC like r3f', () => {
    expect(ndcFromOffset(0, 0, 400, 200)).toEqual({ x: -1, y: 1 });
    expect(ndcFromOffset(200, 100, 400, 200)).toEqual({ x: 0, y: 0 });
    expect(ndcFromOffset(400, 200, 400, 200)).toEqual({ x: 1, y: -1 });
  });

  it('hits each witness proxy first at a worthwhile number of pixels', () => {
    const cam = makeCamera();
    for (const w of PART_ORDER) {
      expect(visiblePixels(cam, w).length, w).toBeGreaterThanOrEqual(60);
    }
  });

  it('hits the proxy first from the projected centre of every unoccluded part', () => {
    const cam = makeCamera();
    for (const w of PART_ORDER) {
      // Other proxies stand in front of the stator and bearing centres; the pixel-count test covers them.
      if (w === 'stator' || w === 'bearing') continue;
      const c = proxyBoxes()[w].getCenter(new Vector3()).project(cam);
      expect(pick(cam, { x: c.x, y: c.y }), w).toBe(w);
    }
  });

  it('hits nothing at an empty corner', () => {
    const cam = makeCamera();
    expect(pick(cam, { x: -0.98, y: 0.98 })).toBeNull();
    expect(pick(cam, { x: 0.98, y: -0.98 })).toBeNull();
  });

  it('projects every proxy to at least about 12 x 10 internal pixels', () => {
    const cam = makeCamera();
    const boxes = proxyBoxes();
    for (const w of PART_ORDER) {
      const b = boxes[w];
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const x of [b.min.x, b.max.x]) {
        for (const y of [b.min.y, b.max.y]) {
          for (const z of [b.min.z, b.max.z]) {
            const p = new Vector3(x, y, z).project(cam);
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
          }
        }
      }
      const px = ((maxX - minX) / 2) * W;
      const py = ((maxY - minY) / 2) * H;
      expect(px, `${w} width`).toBeGreaterThanOrEqual(12);
      expect(py, `${w} height`).toBeGreaterThanOrEqual(10);
    }
  });

  it('moves the hit point with the image under a shake view offset', () => {
    const cam = makeCamera();
    const point = visibleWorldPoint(cam, 'stator');
    const before = point.clone().project(cam);
    cam.setViewOffset(W, H, 2, -1, W, H);
    cam.updateProjectionMatrix();
    const after = point.clone().project(cam);
    // The image shifts by the view offset: 2 pixels in x, -1 in y.
    expect(Math.abs(after.x - before.x)).toBeCloseTo((2 * 2) / W, 6);
    expect(Math.abs(after.y - before.y)).toBeCloseTo((2 * 1) / H, 6);
    // The ray through the shifted pixel still lands on the same part.
    expect(pick(cam, { x: after.x, y: after.y })).toBe('stator');
  });

  it('selects only when the scene is selectable', () => {
    expect(selectTarget({ selectable: false }, 'belt')).toBeNull();
    expect(selectTarget({ selectable: true }, 'belt')).toBe('belt');
  });

  it('prefers focus over hover for the outline', () => {
    expect(outlineTarget('drive', 'belt')).toBe('drive');
    expect(outlineTarget(null, 'belt')).toBe('belt');
    expect(outlineTarget(null, null)).toBeNull();
  });
});

/** The scene groups that make up each witness's part. */
const OWN_GROUPS: Record<Witness, readonly string[]> = {
  drive: ['drive'],
  stator: ['motor'],
  belt: ['belt', 'encoder'],
  logbook: ['plc'],
  bearing: ['bearing'],
  'day-shift': ['wallNote', 'noteInk'],
  'night-watch': ['clipboard', 'clipboardInk'],
};

describe('picking against the drawn scene', () => {
  const cam = makeCamera();
  const res = buildSceneResources(makeRenderTarget, parts);
  res.parts.clipboardInk.visible = true;
  res.parts.noteInk.visible = true;
  res.root.updateMatrixWorld(true);
  const drawn: Mesh[] = Object.values(res.parts).filter(
    (m) => m.visible && m.name !== 'beaconCones',
  );
  const boxes = proxyBoxes();
  const ray = new Raycaster();

  /** Name of the nearest drawn mesh along the ray, or null. */
  function nearestDrawn(ndc: { x: number; y: number }): {
    name: string;
    distance: number;
  } | null {
    ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam);
    const hit = ray.intersectObjects(drawn, false)[0];
    return hit ? { name: hit.object.name, distance: hit.distance } : null;
  }

  function stats(w: Witness): { clickable: number; shown: number; hidden: number } {
    let clickable = 0;
    let shown = 0;
    let hidden = 0;
    const own = OWN_GROUPS[w];
    for (let py = 0; py < H; py += 1) {
      for (let px = 0; px < W; px += 1) {
        const ndc = ndcFromOffset(px + 0.5, py + 0.5, W, H);
        if (pick(cam, ndc) !== w) continue;
        clickable += 1;
        ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam);
        const entry = ray.ray.intersectBox(boxes[w], new Vector3());
        const near = nearestDrawn(ndc);
        if (near === null) continue;
        if (own.includes(near.name)) shown += 1;
        else if (entry && near.distance < entry.distanceTo(ray.ray.origin) - 0.02) hidden += 1;
      }
    }
    return { clickable, shown, hidden };
  }

  it('every part shows its own geometry in a clear clickable area, mostly unobscured', () => {
    for (const w of PART_ORDER) {
      const s = stats(w);
      expect(s.shown, `${w} visible clickable pixels`).toBeGreaterThanOrEqual(40);
      expect(s.hidden / s.clickable, `${w} share hidden by other objects`).toBeLessThan(0.5);
    }
  }, 120_000);
});

/**
 * The same checks with the Notebook open: the room view narrows and the
 * internal render is 278 x 240 (2.5, 3.3, R13). Nothing above changes.
 */
describe('picking at the notebook-open internal size (278 x 240)', () => {
  const NW = 278;
  const NH = 240;
  const cam = new PerspectiveCamera(
    CAMERA_PRESETS.investigation.fov,
    NW / NH,
    0.1,
    40,
  );
  cam.position.set(...CAMERA_PRESETS.investigation.position);
  cam.lookAt(new Vector3(...CAMERA_PRESETS.investigation.target));
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  const res = buildSceneResources(makeRenderTarget, parts);
  res.parts.clipboardInk.visible = true;
  res.parts.noteInk.visible = true;
  res.root.updateMatrixWorld(true);
  const drawn: Mesh[] = Object.values(res.parts).filter(
    (m) => m.visible && m.name !== 'beaconCones',
  );
  const boxes = proxyBoxes();
  const ray = new Raycaster();

  function clickable(w: Witness): number {
    let n = 0;
    for (let py = 0; py < NH; py += 1) {
      for (let px = 0; px < NW; px += 1) {
        if (pick(cam, ndcFromOffset(px + 0.5, py + 0.5, NW, NH)) === w) n += 1;
      }
    }
    return n;
  }

  it('hits each witness proxy first at a worthwhile number of pixels', () => {
    for (const w of PART_ORDER) {
      expect(clickable(w), w).toBeGreaterThanOrEqual(60);
    }
  }, 120_000);

  it('hits the proxy first from the projected centre of every unoccluded part', () => {
    for (const w of PART_ORDER) {
      if (w === 'stator' || w === 'bearing') continue;
      const c = boxes[w].getCenter(new Vector3()).project(cam);
      expect(pick(cam, { x: c.x, y: c.y }), w).toBe(w);
    }
  });

  it('hits nothing at an empty corner', () => {
    expect(pick(cam, { x: -0.98, y: 0.98 })).toBeNull();
    expect(pick(cam, { x: 0.98, y: -0.98 })).toBeNull();
  });

  it('projects every proxy to at least about 12 x 10 internal pixels', () => {
    for (const w of PART_ORDER) {
      const b = boxes[w];
      const xs: number[] = [];
      const ys: number[] = [];
      for (const x of [b.min.x, b.max.x]) {
        for (const y of [b.min.y, b.max.y]) {
          for (const z of [b.min.z, b.max.z]) {
            const p = new Vector3(x, y, z).project(cam);
            xs.push(p.x);
            ys.push(p.y);
          }
        }
      }
      expect(((Math.max(...xs) - Math.min(...xs)) / 2) * NW, `${w} width`).toBeGreaterThanOrEqual(12);
      expect(((Math.max(...ys) - Math.min(...ys)) / 2) * NH, `${w} height`).toBeGreaterThanOrEqual(10);
    }
  });

  it('every part shows its own geometry in a clear clickable area, mostly unobscured', () => {
    for (const w of PART_ORDER) {
      let click = 0;
      let shown = 0;
      let hidden = 0;
      const own = OWN_GROUPS[w];
      for (let py = 0; py < NH; py += 1) {
        for (let px = 0; px < NW; px += 1) {
          const ndc = ndcFromOffset(px + 0.5, py + 0.5, NW, NH);
          if (pick(cam, ndc) !== w) continue;
          click += 1;
          ray.setFromCamera(new Vector2(ndc.x, ndc.y), cam);
          const entry = ray.ray.intersectBox(boxes[w], new Vector3());
          const near = ray.intersectObjects(drawn, false)[0];
          if (near === undefined) continue;
          if (own.includes(near.object.name)) shown += 1;
          else if (entry && near.distance < entry.distanceTo(ray.ray.origin) - 0.02) hidden += 1;
        }
      }
      expect(shown, `${w} visible clickable pixels`).toBeGreaterThanOrEqual(40);
      expect(hidden / click, `${w} share hidden by other objects`).toBeLessThan(0.5);
    }
  }, 120_000);
});
