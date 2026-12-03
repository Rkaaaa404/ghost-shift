import * as THREE from "three";

export const GHOST_IMAGE_URLS = [
  "/assets/ghost_cracked.png",
  "/assets/ghost_void.png",
  "/assets/ghost_stalker.png",
  "/assets/ghost_jumpsuit.png",
  "/assets/ghost_jumpsuit_face.png",
] as const;
export type GhostImageUrl = (typeof GHOST_IMAGE_URLS)[number];

export const GHOST_IMAGE_SIZE: Readonly<Record<GhostImageUrl, { w: number; h: number }>> = {
  "/assets/ghost_cracked.png": { w: 512, h: 512 },
  "/assets/ghost_void.png": { w: 512, h: 512 },
  "/assets/ghost_stalker.png": { w: 512, h: 512 },
  "/assets/ghost_jumpsuit.png": { w: 512, h: 768 },
  "/assets/ghost_jumpsuit_face.png": { w: 512, h: 512 },
};

/** Minimal surface of HTMLImageElement used here, so tests can inject fakes. */
export interface DecodableImage {
  src: string;
  decoding: "sync" | "async" | "auto";
  decode(): Promise<void>;
}

export interface PreloadDeps {
  createImage: () => DecodableImage;
  warn: (message: string) => void;
}

export interface PreloadReport {
  loaded: GhostImageUrl[];
  failed: GhostImageUrl[];
}

const decodedImages = new Map<GhostImageUrl, DecodableImage>();
let preloadPromise: Promise<PreloadReport> | null = null;

function defaultCreateImage(): DecodableImage {
  if (typeof Image === "undefined") {
    throw new Error("Image is not available in this environment");
  }
  return new Image();
}

async function loadOne(url: GhostImageUrl, createImage: () => DecodableImage): Promise<DecodableImage> {
  const img = createImage();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  return img;
}

export function preloadGhostImages(deps?: Partial<PreloadDeps>): Promise<PreloadReport> {
  if (preloadPromise) return preloadPromise;
  const createImage = deps?.createImage ?? defaultCreateImage;
  const warn = deps?.warn ?? ((m: string): void => console.warn(m));

  preloadPromise = (async (): Promise<PreloadReport> => {
    const urls: readonly GhostImageUrl[] = GHOST_IMAGE_URLS;
    const results = await Promise.allSettled(urls.map((url) => loadOne(url, createImage)));
    const report: PreloadReport = { loaded: [], failed: [] };
    results.forEach((result, i) => {
      const url = urls[i];
      if (result.status === "fulfilled") {
        decodedImages.set(url, result.value);
        report.loaded.push(url);
      } else {
        report.failed.push(url);
        const reason: unknown = result.reason;
        const detail = reason instanceof Error ? reason.message : String(reason);
        warn(`[jumpscarePreload] failed to decode ${url}: ${detail}`);
      }
    });
    return report;
  })();
  return preloadPromise;
}

export function getDecodedGhostImage(url: GhostImageUrl): DecodableImage | undefined {
  return decodedImages.get(url);
}

export function buildGhostTextures(
  renderer: Pick<THREE.WebGLRenderer, "initTexture">,
  cache: Map<string, THREE.Texture>
): number {
  let created = 0;
  for (const [url, img] of decodedImages) {
    if (cache.has(url)) continue;
    const tex = new THREE.Texture(img as unknown as HTMLImageElement);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    renderer.initTexture(tex);
    cache.set(url, tex);
    created += 1;
  }
  return created;
}

export function prewarmObject(
  renderer: Pick<THREE.WebGLRenderer, "compile" | "initTexture">,
  scene: THREE.Scene,
  camera: THREE.Camera,
  root: THREE.Object3D
): void {
  renderer.compile(scene, camera);
  const textures = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats: THREE.Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      for (const t of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.emissiveMap]) {
        if (t) textures.add(t);
      }
    }
  });
  for (const t of textures) renderer.initTexture(t);
}

export function resetGhostPreloadForTests(): void {
  preloadPromise = null;
  decodedImages.clear();
}
