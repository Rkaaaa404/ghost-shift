import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as THREE from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { JUMPSCARE_SCENARIOS } from "../sim/jumpscareDirector";
import {
  GHOST_IMAGE_SIZE,
  GHOST_IMAGE_URLS,
  buildGhostTextures,
  getDecodedGhostImage,
  preloadGhostImages,
  prewarmObject,
  resetGhostPreloadForTests,
  type DecodableImage,
} from "./jumpscarePreload";

function fakeImage(failUrl?: string): () => DecodableImage {
  return () => {
    const img: DecodableImage = {
      src: "",
      decoding: "auto",
      decode: () => (img.src === failUrl ? Promise.reject(new Error("boom")) : Promise.resolve()),
    };
    return img;
  };
}

beforeEach(() => resetGhostPreloadForTests());

describe("ghost image manifest", () => {
  it("contains every scenario ghostImage with no duplicates", () => {
    const urls: readonly string[] = GHOST_IMAGE_URLS;
    for (const s of Object.values(JUMPSCARE_SCENARIOS)) expect(urls).toContain(s.ghostImage);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("matches the PNG IHDR dimensions on disk", () => {
    for (const url of GHOST_IMAGE_URLS) {
      const buf = readFileSync(resolve(process.cwd(), "public", url.replace(/^\//, "")));
      expect(buf.subarray(1, 4).toString("ascii")).toBe("PNG");
      expect(buf.readUInt32BE(16)).toBe(GHOST_IMAGE_SIZE[url].w);
      expect(buf.readUInt32BE(20)).toBe(GHOST_IMAGE_SIZE[url].h);
    }
  });
});

describe("preloadGhostImages", () => {
  it("loads all, is idempotent, and exposes decoded images", async () => {
    const createImage = vi.fn(fakeImage());
    const warn = vi.fn();
    const p1 = preloadGhostImages({ createImage, warn });
    const p2 = preloadGhostImages({ createImage, warn });
    expect(p2).toBe(p1);
    const report = await p1;
    expect(report.loaded).toHaveLength(5);
    expect(report.failed).toHaveLength(0);
    expect(createImage).toHaveBeenCalledTimes(5);
    expect(warn).not.toHaveBeenCalled();
    for (const url of GHOST_IMAGE_URLS) {
      const img = getDecodedGhostImage(url);
      expect(img?.src).toBe(url);
      expect(img?.decoding).toBe("async");
    }
  });

  it("survives one failure with a single warning", async () => {
    const warn = vi.fn();
    const report = await preloadGhostImages({
      createImage: fakeImage("/assets/ghost_void.png"),
      warn,
    });
    expect(report.loaded).toHaveLength(4);
    expect(report.failed).toEqual(["/assets/ghost_void.png"]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(getDecodedGhostImage("/assets/ghost_void.png")).toBeUndefined();
  });

  it("reports all failed when Image is unavailable", async () => {
    const warn = vi.fn();
    const report = await preloadGhostImages({ warn });
    expect(report.loaded).toHaveLength(0);
    expect(report.failed).toHaveLength(5);
    expect(warn).toHaveBeenCalledTimes(5);
  });
});

describe("buildGhostTextures", () => {
  it("creates one texture per image, then none", async () => {
    await preloadGhostImages({ createImage: fakeImage(), warn: vi.fn() });
    const initTexture = vi.fn();
    const cache = new Map<string, THREE.Texture>();
    expect(buildGhostTextures({ initTexture }, cache)).toBe(5);
    expect(initTexture).toHaveBeenCalledTimes(5);
    expect(cache.size).toBe(5);
    for (const tex of cache.values()) {
      expect(tex.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(tex.magFilter).toBe(THREE.NearestFilter);
    }
    expect(buildGhostTextures({ initTexture }, cache)).toBe(0);
    expect(initTexture).toHaveBeenCalledTimes(5);
  });
});

describe("prewarmObject", () => {
  it("compiles once and inits each unique texture once", () => {
    const shared = new THREE.Texture();
    const normal = new THREE.Texture();
    const a = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: shared }));
    const b = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ map: shared, normalMap: normal })
    );
    b.visible = false;
    const root = new THREE.Group().add(a, b);
    const compile = vi.fn();
    const initTexture = vi.fn();
    prewarmObject({ compile, initTexture }, new THREE.Scene(), new THREE.PerspectiveCamera(), root);
    expect(compile).toHaveBeenCalledTimes(1);
    expect(initTexture).toHaveBeenCalledTimes(2);
    expect(b.visible).toBe(false);
  });
});
