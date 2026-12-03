import * as THREE from "three";

/**
 * PSX/VHS post pass: scene -> one HalfFloat render target -> one full-screen
 * triangle -> canvas. Converts linear -> sRGB exactly once (manual OETF), then
 * applies chroma offset, grain, vignette, scanlines and 4x4 Bayer dithering in
 * display space.
 */

export interface PsxPostFXOptions {
  /** Quantization levels per channel (32 = 15-bit PSX). */
  colorLevels?: number;
  /** 0 = plain rounding, 1 = full Bayer dithering. */
  ditherStrength?: number;
  /** Darkening on alternating drawing-buffer rows. */
  scanline?: number;
  /** Corner darkening. */
  vignette?: number;
  /** Peak-to-peak grain amplitude. */
  grain?: number;
  /** Horizontal R/B channel offset in drawing-buffer pixels. */
  chromaPx?: number;
  /** Advance time-based terms. Defaults to !prefers-reduced-motion. */
  animate?: boolean;
}

export interface PsxPostFX {
  readonly enabled: boolean;
  render(scene: THREE.Scene, camera: THREE.Camera, timeSec: number): void;
  setSize(drawingBufferWidth: number, drawingBufferHeight: number): void;
  dispose(): void;
}

const STORAGE_KEY = "dh47:psx";

const DEFAULTS = {
  colorLevels: 32,
  ditherStrength: 1.0,
  scanline: 0.045,
  vignette: 0.22,
  grain: 0.018,
  chromaPx: 0.5,
} as const;

export const PSX_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// No colorspace_fragment include: toSRGB below is the single linear -> sRGB conversion.
export const PSX_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D tScene;
uniform vec2 uResolution;
uniform float uTime;
uniform float uLevels;
uniform float uDither;
uniform float uScan;
uniform float uVignette;
uniform float uGrain;
uniform float uChromaPx;
varying vec2 vUv;

vec3 toSRGB(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

float bayer2(vec2 a) {
  a = floor(a);
  return fract(a.x * 0.5 + a.y * a.y * 0.75);
}

float bayer4(vec2 a) {
  return bayer2(0.5 * a) * 0.25 + bayer2(a);
}

void main() {
  float dx = uChromaPx / uResolution.x;
  vec3 lin = vec3(
    texture2D(tScene, vUv + vec2(dx, 0.0)).r,
    texture2D(tScene, vUv).g,
    texture2D(tScene, vUv - vec2(dx, 0.0)).b
  );
  vec3 s = toSRGB(lin);

  float n = fract(sin(dot(gl_FragCoord.xy + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
  s += (n - 0.5) * uGrain;

  vec2 d = vUv - 0.5;
  s *= 1.0 - uVignette * smoothstep(0.18, 0.62, dot(d, d) * 2.0);
  s *= 1.0 - uScan * step(1.0, mod(gl_FragCoord.y, 2.0));

  float steps = uLevels - 1.0;
  s = floor(s * steps + mix(0.5, bayer4(gl_FragCoord.xy), uDither)) / steps;
  gl_FragColor = vec4(clamp(s, 0.0, 1.0), 1.0);
}
`;

/** `?psx=0` or localStorage["dh47:psx"] === "0" disables the pass. */
export function isPsxPostFXEnabled(
  search: string,
  storage: Pick<Storage, "getItem"> | null
): boolean {
  if (new URLSearchParams(search).get("psx") === "0") return false;
  if (storage) {
    try {
      if (storage.getItem(STORAGE_KEY) === "0") return false;
    } catch {
      // Storage access can throw (private mode, sandboxed iframe); treat as unset.
    }
  }
  return true;
}

function safeLocalStorage(): Pick<Storage, "getItem"> | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function defaultAnimate(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function createPsxPostFX(
  renderer: THREE.WebGLRenderer,
  opts: PsxPostFXOptions = {}
): PsxPostFX {
  const search = typeof location === "undefined" ? "" : location.search;
  const enabled = isPsxPostFXEnabled(search, safeLocalStorage());

  if (!enabled) {
    return {
      enabled,
      render(scene, camera) {
        renderer.render(scene, camera);
      },
      setSize() {},
      dispose() {},
    };
  }

  const animate = opts.animate ?? defaultAnimate();
  const initial = renderer.getDrawingBufferSize(new THREE.Vector2());
  const width = Math.max(1, initial.x);
  const height = Math.max(1, initial.y);

  const target = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    depthBuffer: true,
    stencilBuffer: false,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  );

  const material = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: target.texture },
      uResolution: { value: new THREE.Vector2(width, height) },
      uTime: { value: 0 },
      uLevels: { value: opts.colorLevels ?? DEFAULTS.colorLevels },
      uDither: { value: opts.ditherStrength ?? DEFAULTS.ditherStrength },
      uScan: { value: opts.scanline ?? DEFAULTS.scanline },
      uVignette: { value: opts.vignette ?? DEFAULTS.vignette },
      uGrain: { value: opts.grain ?? DEFAULTS.grain },
      uChromaPx: { value: opts.chromaPx ?? DEFAULTS.chromaPx },
    },
    vertexShader: PSX_VERTEX_SHADER,
    fragmentShader: PSX_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const postScene = new THREE.Scene();
  postScene.add(mesh);
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const resolution = material.uniforms.uResolution.value as THREE.Vector2;
  const timeUniform = material.uniforms.uTime;

  return {
    enabled,
    render(scene, camera, timeSec) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      timeUniform.value = animate ? timeSec : 0;
      renderer.render(postScene, postCamera);
    },
    setSize(drawingBufferWidth, drawingBufferHeight) {
      const w = Math.max(1, Math.floor(drawingBufferWidth));
      const h = Math.max(1, Math.floor(drawingBufferHeight));
      target.setSize(w, h);
      resolution.set(w, h);
    },
    dispose() {
      target.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
