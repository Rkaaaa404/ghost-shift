import { NearestFilter, SRGBColorSpace, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import {
  CHROMA_PX,
  chromaFor,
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
    expect(Object.keys(mat.uniforms).sort()).toEqual(['tScene', 'uChroma', 'uRes']);
    expect(UPSCALE_FRAGMENT).not.toMatch(/uTime/i);
  });

  it('declares the chroma uniform and starts it at 0 (no offset)', () => {
    expect(UPSCALE_FRAGMENT).toContain('uniform float uChroma;');
    const mat = makeUpscaleMaterial(new Texture());
    expect(mat.uniforms.uChroma?.value).toBe(0);
  });

  it('keeps the green sample on the pixel and offsets red and blue by the chroma shift', () => {
    expect(UPSCALE_FRAGMENT).toContain('texelFetch(tScene, px, 0).g');
    expect(UPSCALE_FRAGMENT).toMatch(/texelFetch\(tScene, lo, 0\)\.r/);
    expect(UPSCALE_FRAGMENT).toMatch(/texelFetch\(tScene, hi, 0\)\.b/);
    expect(UPSCALE_FRAGMENT).toMatch(/lo = clamp\(px - ivec2\(c, 0\)/);
    expect(UPSCALE_FRAGMENT).toMatch(/hi = clamp\(px \+ ivec2\(c, 0\)/);
  });

  it('with a zero shift, lo and hi equal px, so the three samples are the old single texel', () => {
    expect(UPSCALE_FRAGMENT).toContain('int c = int(uChroma);');
  });

  it('maps reduced motion to no offset and normal motion to one pixel', () => {
    expect(CHROMA_PX).toBe(1);
    expect(chromaFor(true)).toBe(0);
    expect(chromaFor(false)).toBe(CHROMA_PX);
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
