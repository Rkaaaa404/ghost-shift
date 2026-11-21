import { NearestFilter, SRGBColorSpace, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import {
  makePostScene,
  makeUpscaleMaterial,
  RENDER_TARGET_OPTIONS,
  UPSCALE_FRAGMENT,
} from './upscale';

describe('upscale pass', () => {
  it('samples only with texelFetch', () => {
    expect(UPSCALE_FRAGMENT).toContain('texelFetch(');
    expect(UPSCALE_FRAGMENT).not.toMatch(/\btexture\s*\(/);
    expect(UPSCALE_FRAGMENT).not.toContain('texture2D(');
  });

  it('uses the standard 4x4 Bayer matrix (a permutation of 0 to 15)', () => {
    const m = /float\[16\]\(([^)]*)\)/.exec(UPSCALE_FRAGMENT);
    expect(m).not.toBeNull();
    const values = (m?.[1] ?? '')
      .split(',')
      .map((s) => Number(s.trim().replace(/\.$/, '')));
    expect(values).toHaveLength(16);
    expect([...values].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 16 }, (_, i) => i),
    );
    expect(values.slice(0, 4)).toEqual([0, 8, 2, 10]);
  });

  it('quantises to 31 steps (5 bits per channel)', () => {
    expect(UPSCALE_FRAGMENT).toContain('* 31.0');
    expect(UPSCALE_FRAGMENT).toContain('/ 31.0');
  });

  it('has no time-like uniform, so the dither cannot animate', () => {
    const mat = makeUpscaleMaterial(new Texture());
    expect(Object.keys(mat.uniforms).sort()).toEqual(['tScene', 'uRes']);
    expect(UPSCALE_FRAGMENT).not.toMatch(/uTime|uniform float/i);
  });

  it('sets the render-target options and material flags of the design', () => {
    expect(RENDER_TARGET_OPTIONS.minFilter).toBe(NearestFilter);
    expect(RENDER_TARGET_OPTIONS.magFilter).toBe(NearestFilter);
    expect(RENDER_TARGET_OPTIONS.generateMipmaps).toBe(false);
    expect(RENDER_TARGET_OPTIONS.colorSpace).toBe(SRGBColorSpace);
    expect(RENDER_TARGET_OPTIONS.depthBuffer).toBe(true);
    expect(RENDER_TARGET_OPTIONS.samples).toBe(0);
    const mat = makeUpscaleMaterial(new Texture());
    expect(mat.depthTest).toBe(false);
    expect(mat.depthWrite).toBe(false);
    expect(mat.toneMapped).toBe(false);
  });

  it('builds a post scene with one unculled full-screen quad', () => {
    const post = makePostScene(new Texture());
    expect(post.scene.children).toHaveLength(1);
    expect(post.quad.frustumCulled).toBe(false);
  });
});
