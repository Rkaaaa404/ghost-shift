import { MeshLambertMaterial, Vector2 } from 'three';
import type { MeshLambertMaterialParameters } from 'three';
import { FEATURES } from '../constants';

/** Shared uniform object: updating `.value` on resize needs no recompile (8.6). */
export const psxUniforms = { uSnapRes: { value: new Vector2(427, 240) } };

const COMMON_INCLUDE = '#include <common>';
const PROJECT_INCLUDE = '#include <project_vertex>';

/** Snaps clip-space xy to the internal pixel grid; lighting and fog use mvPosition, which stays untouched. */
export const SNAP_CHUNK = /* glsl */ `#include <project_vertex>
#ifdef GS_SNAP
  if (gl_Position.w > 0.0) {
    vec2 grid = uSnapRes * 0.5;
    vec2 ndc = gl_Position.xy / gl_Position.w;
    gl_Position.xy = (floor(ndc * grid + 0.5) / grid) * gl_Position.w;
  }
#endif`;

const cacheKey = (): string => (FEATURES.snap ? 'gs-psx-snap-1' : 'gs-psx-0');

interface PatchableShader {
  vertexShader: string;
  uniforms: Record<string, unknown>;
  defines?: Record<string, unknown>;
}

/** Patches a three Lambert shader; throws if an include is missing so a no-op `.replace` cannot ship. */
export function patchPsxShader(shader: PatchableShader): void {
  if (
    !shader.vertexShader.includes(COMMON_INCLUDE) ||
    !shader.vertexShader.includes(PROJECT_INCLUDE)
  ) {
    throw new Error('psx-material: expected three include not found');
  }
  shader.uniforms.uSnapRes = psxUniforms.uSnapRes;
  shader.defines = { ...(shader.defines ?? {}), ...(FEATURES.snap ? { GS_SNAP: '' } : {}) };
  shader.vertexShader = shader.vertexShader
    .replace(COMMON_INCLUDE, `${COMMON_INCLUDE}\nuniform vec2 uSnapRes;`)
    .replace(PROJECT_INCLUDE, SNAP_CHUNK);
}

export function makePsxMaterial(
  params: MeshLambertMaterialParameters,
): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ ...params, fog: true });
  m.onBeforeCompile = (shader) => {
    patchPsxShader(shader);
  };
  m.customProgramCacheKey = cacheKey;
  return m;
}
