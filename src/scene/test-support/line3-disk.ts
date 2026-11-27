import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseLine3, type Line3Parts } from '../assets/line3';

/** Repository root, from this file (src/scene/test-support). */
const ROOT = new URL('../../../', import.meta.url);
const GLB_URL = new URL('public/models/line3.glb', ROOT);
const MANIFEST_URL = new URL('art/blender/line3.manifest.json', ROOT);

const REGENERATE = 'Run: powershell -NoProfile -File art/build.ps1';

export interface ManifestGroup {
  triangles: number;
  vertices: number;
  budget: number;
  origin: [number, number, number];
  bounds: { min: [number, number, number]; max: [number, number, number] };
  albedo: { mean: number; max: number } | null;
}

export interface Line3Manifest {
  schema: number;
  generator: string;
  blender: string;
  units: string;
  glb: { file: string; bytes: number };
  totals: { groups: number; triangles: number; vertices: number };
  groups: Record<string, ManifestGroup>;
}

function unreadable(url: URL, cause: unknown): Error {
  const detail = cause instanceof Error ? cause.message : String(cause);
  return new Error(`cannot read ${fileURLToPath(url)} (${detail}). ${REGENERATE}`);
}

/** The committed GLB as an ArrayBuffer, exactly the bytes the game would fetch. */
export function readGlbBytes(): ArrayBuffer {
  let bytes: Buffer;
  try {
    bytes = readFileSync(GLB_URL);
  } catch (error) {
    throw unreadable(GLB_URL, error);
  }
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

/** The manifest the build script wrote next to the GLB. */
export function readManifest(): Line3Manifest {
  let text: string;
  try {
    text = readFileSync(MANIFEST_URL, 'utf8');
  } catch (error) {
    throw unreadable(MANIFEST_URL, error);
  }
  return JSON.parse(text) as Line3Manifest;
}

/** The committed file parsed through the same loader the game uses. */
export function loadLine3FromDisk(): Promise<Line3Parts> {
  return parseLine3(readGlbBytes());
}
