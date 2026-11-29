import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const loader = new GLTFLoader();

export interface LoadedGLB {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationClip[];
  playClip: (nameMatch: RegExp) => void;
}

/**
 * Loads a GLB asset, enables shadows on all meshes, normalizes its scale
 * to targetHeight (in meters), and seats its bounding-box bottom at y = 0.
 */
export function loadNormalizedGLB(
  url: string,
  targetHeight: number,
  onReady: (loaded: LoadedGLB) => void
): void {
  loader.load(
    url,
    (gltf) => {
      const root = gltf.scene;
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      const scale = size.y > 0.001 ? targetHeight / size.y : 1;
      root.scale.setScalar(scale);

      // Recompute bounds after scaling so feet / base sit cleanly at y = 0
      root.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(root);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);
      root.position.set(-center.x, -scaledBox.min.y, -center.z);

      const wrapper = new THREE.Group();
      wrapper.add(root);

      let mixer: THREE.AnimationMixer | null = null;
      const clips = gltf.animations ?? [];
      let currentAction: THREE.AnimationAction | null = null;

      if (clips.length > 0) {
        mixer = new THREE.AnimationMixer(root);
      }

      const playClip = (nameMatch: RegExp) => {
        if (!mixer || clips.length === 0) return;
        const clip = clips.find((c) => nameMatch.test(c.name)) ?? clips[0];
        const nextAction = mixer.clipAction(clip);
        if (currentAction === nextAction) return;
        currentAction?.fadeOut(0.2);
        nextAction.reset().fadeIn(0.2).play();
        currentAction = nextAction;
      };

      // Default idle animation if present
      if (clips.length > 0) {
        playClip(/idle|stand|breath|wait/i);
      }

      onReady({ group: wrapper, mixer, clips, playClip });
    },
    undefined,
    () => {
      // Silent fallback if asset unavailable in headless/offline mode
    }
  );
}
