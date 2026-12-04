import {
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderTarget,
} from 'three';
import type { Texture } from 'three';

export const UPSCALE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/**
 * Three texelFetch per canvas pixel (nearest by construction): red from one pixel to the left
 * and blue from one to the right of green when `uChroma` is set. Fixed 4x4 Bayer, 5 bits per
 * channel. At `uChroma` 0 the three reads are one texel.
 */
export const UPSCALE_FRAGMENT = /* glsl */ `
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uChroma;
varying vec2 vUv;
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  ivec2 px = clamp(ivec2(floor(vUv * uRes)), ivec2(0), ivec2(uRes) - 1);
  int c = int(uChroma);
  ivec2 lo = clamp(px - ivec2(c, 0), ivec2(0), ivec2(uRes) - 1);
  ivec2 hi = clamp(px + ivec2(c, 0), ivec2(0), ivec2(uRes) - 1);
  vec3 lin = vec3(texelFetch(tScene, lo, 0).r, texelFetch(tScene, px, 0).g, texelFetch(tScene, hi, 0).b);
  float t = (BAYER[(px.x & 3) + ((px.y & 3) << 2)] + 0.5) / 16.0;
  vec3 q = floor(clamp(toSrgb(lin), 0.0, 1.0) * 31.0 + t) / 31.0;
  gl_FragColor = vec4(q, 1.0);
}
`;

/** The red and blue shift in source pixels when chroma is on (night-atmosphere D14). */
export const CHROMA_PX = 1;

/** The `uChroma` value for a frame: no offset under reduced motion, `CHROMA_PX` otherwise. */
export function chromaFor(reducedMotion: boolean): number {
  return reducedMotion ? 0 : CHROMA_PX;
}

export const RENDER_TARGET_OPTIONS = {
  minFilter: NearestFilter,
  magFilter: NearestFilter,
  generateMipmaps: false,
  colorSpace: SRGBColorSpace,
  depthBuffer: true,
  samples: 0,
} as const;

export function makeRenderTarget(w: number, h: number): WebGLRenderTarget {
  return new WebGLRenderTarget(w, h, { ...RENDER_TARGET_OPTIONS });
}

export function makeUpscaleMaterial(rtTexture: Texture): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      tScene: { value: rtTexture },
      uRes: { value: new Vector2(427, 240) },
      uChroma: { value: 0 },
    },
    vertexShader: UPSCALE_VERTEX,
    fragmentShader: UPSCALE_FRAGMENT,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

export interface PostScene {
  scene: Scene;
  camera: OrthographicCamera;
  quad: Mesh<PlaneGeometry, ShaderMaterial>;
}

export function makePostScene(rtTexture: Texture): PostScene {
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new Mesh(new PlaneGeometry(2, 2), makeUpscaleMaterial(rtTexture));
  quad.frustumCulled = false;
  scene.add(quad);
  return { scene, camera, quad };
}
