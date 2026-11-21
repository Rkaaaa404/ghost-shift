import { ShaderLib } from 'three';
import type { WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { FEATURES } from '../constants';
import { makePsxMaterial, psxUniforms, SNAP_CHUNK } from './psx-material';

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

function compile(m: ReturnType<typeof makePsxMaterial>) {
  const shader = {
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
    uniforms: {} as Record<string, unknown>,
    defines: {} as Record<string, unknown>,
  };
  m.onBeforeCompile(
    shader as unknown as WebGLProgramParametersWithUniforms,
    null as unknown as WebGLRenderer,
  );
  return shader;
}

describe('psx material patch', () => {
  const snap = FEATURES.snap;
  afterEach(() => {
    FEATURES.snap = snap;
  });

  it('guards the three Lambert vertex shader strings the patch replaces', () => {
    const v = ShaderLib.lambert.vertexShader;
    expect(count(v, '#include <common>')).toBe(1);
    expect(count(v, '#include <project_vertex>')).toBe(1);
  });

  it('adds the uniform, the snap block and the shared uniform object', () => {
    const shader = compile(makePsxMaterial({ color: 0x808080 }));
    expect(shader.vertexShader).toContain('uniform vec2 uSnapRes;');
    expect(shader.vertexShader).toContain('#ifdef GS_SNAP');
    expect(shader.vertexShader).toContain('floor(ndc * grid + 0.5)');
    expect(shader.vertexShader).toContain(SNAP_CHUNK);
    expect(shader.uniforms.uSnapRes).toBe(psxUniforms.uSnapRes);
  });

  it('defines GS_SNAP when snapping is on and not when it is off', () => {
    FEATURES.snap = true;
    expect(compile(makePsxMaterial({})).defines).toHaveProperty('GS_SNAP');
    FEATURES.snap = false;
    expect(compile(makePsxMaterial({})).defines).not.toHaveProperty('GS_SNAP');
  });

  it('uses one program cache key for every material and turns fog on', () => {
    const a = makePsxMaterial({ color: 0xff0000 });
    const b = makePsxMaterial({ color: 0x00ff00, emissive: 0x111111 });
    expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey());
    expect(a.fog).toBe(true);
    expect(b.fog).toBe(true);
  });

  it('throws when an expected include is missing', () => {
    const m = makePsxMaterial({});
    const shader = {
      vertexShader: 'void main() {}',
      fragmentShader: '',
      uniforms: {},
      defines: {},
    };
    expect(() =>
      m.onBeforeCompile(
        shader as unknown as WebGLProgramParametersWithUniforms,
        null as unknown as WebGLRenderer,
      ),
    ).toThrow();
  });
});
