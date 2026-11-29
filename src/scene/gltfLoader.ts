import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const loader = new GLTFLoader();

export type NPCPoseMode = "idle" | "walk" | "sit" | "work";

export interface LoadedGLB {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationClip[];
  playClip: (nameMatch: RegExp) => void;
  updatePose: (timeSec: number, mode: NPCPoseMode) => void;
}

function findBone(root: THREE.Object3D, pattern: RegExp): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined;
  root.traverse((obj) => {
    if (!found && obj.name && pattern.test(obj.name)) {
      found = obj;
    }
  });
  return found;
}

/**
 * Rotates a bone cleanly so the limb vector (from bone -> childBone) aligns
 * with desiredDir (in root character space), regardless of bind-pose bone axes.
 */
function aimBoneToward(
  root: THREE.Object3D,
  bone: THREE.Object3D | undefined,
  child: THREE.Object3D | undefined,
  desiredDirInRoot: THREE.Vector3
): THREE.Quaternion | null {
  if (!bone || !child || !bone.parent) return null;
  root.updateMatrixWorld(true);

  const pBone = new THREE.Vector3();
  const pChild = new THREE.Vector3();
  bone.getWorldPosition(pBone);
  child.getWorldPosition(pChild);

  const curWorldDir = pChild.sub(pBone);
  if (curWorldDir.lengthSq() < 1e-8) return null;
  curWorldDir.normalize();

  const rootWorldQuat = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldQuat);
  const desiredWorldDir = desiredDirInRoot.clone().normalize().applyQuaternion(rootWorldQuat);

  const worldDelta = new THREE.Quaternion().setFromUnitVectors(curWorldDir, desiredWorldDir);
  const parentWorldQuat = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(parentWorldQuat);

  const localDelta = parentWorldQuat
    .clone()
    .invert()
    .multiply(worldDelta)
    .multiply(parentWorldQuat);

  bone.quaternion.premultiply(localDelta);
  return bone.quaternion.clone();
}

export function loadNormalizedGLB(
  url: string,
  targetHeight: number,
  onReady: (loaded: LoadedGLB) => void,
  options?: { isCharacter?: boolean; seated?: boolean }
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

      const clips = gltf.animations ?? [];
      let mixer: THREE.AnimationMixer | null = null;
      let currentAction: THREE.AnimationAction | null = null;

      if (clips.length > 0) {
        mixer = new THREE.AnimationMixer(root);
      }

      // If this is a static/T-pose rigged character (no Idle clip), pose bones naturally!
      const hasUsableAnim = clips.some((c) => /idle|walk|run/i.test(c.name));
      let lArmBase: THREE.Quaternion | null = null;
      let rArmBase: THREE.Quaternion | null = null;
      let lLegBase: THREE.Quaternion | null = null;
      let rLegBase: THREE.Quaternion | null = null;
      let headBase: THREE.Quaternion | null = null;

      const uArmL = findBone(root, /^(upper.?arm.?l|left.?arm|mixamorig:?left.?arm)$/i);
      const lArmL = findBone(root, /^(lower.?arm.?l|left.?fore.?arm|mixamorig:?left.?fore.?arm)$/i);
      const uArmR = findBone(root, /^(upper.?arm.?r|right.?arm|mixamorig:?right.?arm)$/i);
      const lArmR = findBone(root, /^(lower.?arm.?r|right.?fore.?arm|mixamorig:?right.?fore.?arm)$/i);
      const uLegL = findBone(root, /^(upper.?leg.?l|left.?up.?leg|mixamorig:?left.?up.?leg)$/i);
      const lLegL = findBone(root, /^(lower.?leg.?l|left.?leg|mixamorig:?left.?leg)$/i);
      const uLegR = findBone(root, /^(upper.?leg.?r|right.?up.?leg|mixamorig:?right.?up.?leg)$/i);
      const lLegR = findBone(root, /^(lower.?leg.?r|right.?leg|mixamorig:?right.?leg)$/i);
      const headBone = findBone(root, /^(head|mixamorig:?head)$/i);

      if (options?.isCharacter && !hasUsableAnim) {
        // Relax arms down naturally from T-pose (facing +Z)
        const armFwd = options.seated ? 0.35 : 0.14;
        lArmBase = aimBoneToward(root, uArmL, lArmL, new THREE.Vector3(0.18, -0.96, armFwd));
        rArmBase = aimBoneToward(root, uArmR, lArmR, new THREE.Vector3(-0.18, -0.96, armFwd));

        if (options.seated) {
          // Bend thighs forward (+Z) and calves straight down (-Y) for diner booth seating
          lLegBase = aimBoneToward(root, uLegL, lLegL, new THREE.Vector3(0.06, -0.1, 0.99));
          rLegBase = aimBoneToward(root, uLegR, lLegR, new THREE.Vector3(-0.06, -0.1, 0.99));
          const footL = findBone(root, /^(foot.?l|left.?foot|mixamorig:?left.?foot)$/i);
          const footR = findBone(root, /^(foot.?r|right.?foot|mixamorig:?right.?foot)$/i);
          aimBoneToward(root, lLegL, footL, new THREE.Vector3(0, -0.99, 0.08));
          aimBoneToward(root, lLegR, footR, new THREE.Vector3(0, -0.99, 0.08));
        } else {
          lLegBase = uLegL ? uLegL.quaternion.clone() : null;
          rLegBase = uLegR ? uLegR.quaternion.clone() : null;
        }
        headBase = headBone ? headBone.quaternion.clone() : null;
      }

      // Normalize scale & seat bottom on y = 0 AFTER posing
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      const scale = size.y > 0.001 ? targetHeight / size.y : 1;
      root.scale.setScalar(scale);

      root.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(root);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);
      root.position.set(-center.x, -scaledBox.min.y, -center.z);

      const wrapper = new THREE.Group();
      wrapper.add(root);

      const playClip = (nameMatch: RegExp) => {
        if (!mixer || clips.length === 0) return;
        const clip = clips.find((c) => nameMatch.test(c.name));
        if (!clip) return;
        const nextAction = mixer.clipAction(clip);
        if (currentAction === nextAction) return;
        currentAction?.fadeOut(0.2);
        nextAction.reset().fadeIn(0.2).play();
        currentAction = nextAction;
      };

      if (hasUsableAnim) {
        playClip(/idle|stand|breath|wait/i);
      }

      const tmpQ = new THREE.Quaternion();
      const tmpE = new THREE.Euler();

      const updatePose = (timeSec: number, mode: NPCPoseMode) => {
        if (hasUsableAnim) return;
        if (headBone && headBase) {
          tmpE.set(
            mode === "work" ? 0.16 : Math.sin(timeSec * 1.1) * 0.04,
            Math.sin(timeSec * 0.8) * 0.14,
            0
          );
          tmpQ.setFromEuler(tmpE);
          headBone.quaternion.copy(headBase).multiply(tmpQ);
        }
        if (mode === "walk" && uLegL && lLegBase && uLegR && rLegBase) {
          const swing = Math.sin(timeSec * 6.5) * 0.35;
          tmpQ.setFromEuler(tmpE.set(swing, 0, 0));
          uLegL.quaternion.copy(lLegBase).multiply(tmpQ);
          tmpQ.setFromEuler(tmpE.set(-swing, 0, 0));
          uLegR.quaternion.copy(rLegBase).multiply(tmpQ);
        }
        if (uArmL && lArmBase && uArmR && rArmBase) {
          const sway =
            mode === "walk"
              ? Math.sin(timeSec * 6.5) * 0.25
              : mode === "work"
              ? Math.sin(timeSec * 3.8) * 0.18
              : Math.sin(timeSec * 1.4) * 0.04;
          tmpQ.setFromEuler(tmpE.set(sway, 0, 0));
          uArmL.quaternion.copy(lArmBase).multiply(tmpQ);
          tmpQ.setFromEuler(tmpE.set(-sway, 0, 0));
          uArmR.quaternion.copy(rArmBase).multiply(tmpQ);
        }
      };

      onReady({ group: wrapper, mixer, clips, playClip, updatePose });
    },
    undefined,
    () => {
      // Silent fallback if asset unavailable
    }
  );
}
