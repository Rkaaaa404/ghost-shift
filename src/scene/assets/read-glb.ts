import type { Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Parses a glb held in memory. No network: the base path is empty and the file has no images. */
export async function readGlb(data: ArrayBuffer): Promise<Group> {
  const gltf = await new GLTFLoader().parseAsync(data, '');
  return gltf.scene;
}
