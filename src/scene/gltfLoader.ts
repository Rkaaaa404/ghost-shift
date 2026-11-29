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

      const hasUsableAnim = clips.some((c) => /idle|walk|run/i.test(c.name));
      let uArmLBase: THREE.Quaternion | null = null;
      let uArmRBase: THREE.Quaternion | null = null;
      let lArmLBase: THREE.Quaternion | null = null;
      let lArmRBase: THREE.Quaternion | null = null;
      let uLegLBase: THREE.Quaternion | null = null;
      let uLegRBase: THREE.Quaternion | null = null;
      let lLegLBase: THREE.Quaternion | null = null;
      let lLegRBase: THREE.Quaternion | null = null;
      let headBase: THREE.Quaternion | null = null;
      let torsoBase: THREE.Quaternion | null = null;

      const uArmL = findBone(root, /^(upper.?arm.?l|left.?arm|mixamorig:?left.?arm)$/i);
      const lArmL = findBone(root, /^(lower.?arm.?l|left.?fore.?arm|mixamorig:?left.?fore.?arm)$/i);
      const handL = findBone(root, /^(hand.?l|left.?hand|mixamorig:?left.?hand)$/i);
      const uArmR = findBone(root, /^(upper.?arm.?r|right.?arm|mixamorig:?right.?arm)$/i);
      const lArmR = findBone(root, /^(lower.?arm.?r|right.?fore.?arm|mixamorig:?right.?fore.?arm)$/i);
      const handR = findBone(root, /^(hand.?r|right.?hand|mixamorig:?right.?hand)$/i);
      const uLegL = findBone(root, /^(upper.?leg.?l|left.?up.?leg|mixamorig:?left.?up.?leg)$/i);
      const lLegL = findBone(root, /^(lower.?leg.?l|left.?leg|mixamorig:?left.?leg)$/i);
      const footL = findBone(root, /^(foot.?l|left.?foot|mixamorig:?left.?foot)$/i);
      const uLegR = findBone(root, /^(upper.?leg.?r|right.?up.?leg|mixamorig:?right.?up.?leg)$/i);
      const lLegR = findBone(root, /^(lower.?leg.?r|right.?leg|mixamorig:?right.?leg)$/i);
      const footR = findBone(root, /^(foot.?r|right.?foot|mixamorig:?right.?foot)$/i);
      const torsoBone = findBone(root, /^(torso|spine1|spine)$/i);
      const headBone = findBone(root, /^(head|mixamorig:?head)$/i);

      if (options?.isCharacter && !hasUsableAnim) {
        const armFwd = options.seated ? 0.28 : 0.08;
        uArmLBase = aimBoneToward(root, uArmL, lArmL, new THREE.Vector3(0.14, -0.98, armFwd));
        uArmRBase = aimBoneToward(root, uArmR, lArmR, new THREE.Vector3(-0.14, -0.98, armFwd));

        // Natural slight elbow bend forward
        lArmLBase = aimBoneToward(
          root,
          lArmL,
          handL,
          new THREE.Vector3(0.05, options.seated ? -0.35 : -0.88, options.seated ? 0.92 : 0.44)
        );
        lArmRBase = aimBoneToward(
          root,
          lArmR,
          handR,
          new THREE.Vector3(-0.05, options.seated ? -0.35 : -0.88, options.seated ? 0.92 : 0.44)
        );

        if (options.seated) {
          uLegLBase = aimBoneToward(root, uLegL, lLegL, new THREE.Vector3(0.05, -0.08, 0.99));
          uLegRBase = aimBoneToward(root, uLegR, lLegR, new THREE.Vector3(-0.05, -0.08, 0.99));
          lLegLBase = aimBoneToward(root, lLegL, footL, new THREE.Vector3(0, -0.99, 0.08));
          lLegRBase = aimBoneToward(root, lLegR, footR, new THREE.Vector3(0, -0.99, 0.08));
        } else {
          uLegLBase = uLegL ? uLegL.quaternion.clone() : null;
          uLegRBase = uLegR ? uLegR.quaternion.clone() : null;
          lLegLBase = lLegL ? lLegL.quaternion.clone() : null;
          lLegRBase = lLegR ? lLegR.quaternion.clone() : null;
        }
        torsoBase = torsoBone ? torsoBone.quaternion.clone() : null;
        headBase = headBone ? headBone.quaternion.clone() : null;
      }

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
      const basePosY = -scaledBox.min.y;
      root.position.set(-center.x, basePosY, -center.z);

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

        // Subtle torso breathing & walk counter-twist
        if (torsoBone && torsoBase) {
          const twist = mode === "walk" ? Math.sin(timeSec * 5.8) * 0.08 : 0;
          const lean = mode === "work" ? 0.14 : Math.sin(timeSec * 1.8) * 0.025;
          tmpQ.setFromEuler(tmpE.set(lean, twist, 0));
          torsoBone.quaternion.copy(torsoBase).multiply(tmpQ);
        }

        // Organic head glance & breathing nod
        if (headBone && headBase) {
          tmpE.set(
            mode === "work" ? 0.14 : Math.sin(timeSec * 1.3) * 0.045,
            Math.sin(timeSec * 0.75) * 0.16,
            Math.sin(timeSec * 0.5) * 0.03
          );
          tmpQ.setFromEuler(tmpE);
          headBone.quaternion.copy(headBase).multiply(tmpQ);
        }

        // Realistic natural stride: hip swing + knee flexion + subtle vertical hip bounce
        if (mode === "walk" && uLegL && uLegLBase && uLegR && uLegRBase) {
          const phase = timeSec * 5.8;
          const swing = Math.sin(phase) * 0.42;
          root.position.y = basePosY + Math.abs(Math.sin(phase)) * 0.032;

          tmpQ.setFromEuler(tmpE.set(swing, 0, 0));
          uLegL.quaternion.copy(uLegLBase).multiply(tmpQ);
          tmpQ.setFromEuler(tmpE.set(-swing, 0, 0));
          uLegR.quaternion.copy(uLegRBase).multiply(tmpQ);

          if (lLegL && lLegLBase && lLegR && lLegRBase) {
            const kneeL = Math.max(0, -Math.sin(phase)) * 0.58;
            const kneeR = Math.max(0, Math.sin(phase)) * 0.58;
            tmpQ.setFromEuler(tmpE.set(kneeL, 0, 0));
            lLegL.quaternion.copy(lLegLBase).multiply(tmpQ);
            tmpQ.setFromEuler(tmpE.set(kneeR, 0, 0));
            lLegR.quaternion.copy(lLegRBase).multiply(tmpQ);
          }
        } else {
          root.position.y = basePosY;
        }

        // Arm & forearm natural swing
        if (uArmL && uArmLBase && uArmR && uArmRBase) {
          const armSwing =
            mode === "walk"
              ? Math.sin(timeSec * 5.8) * 0.34
              : mode === "work"
              ? -0.35 + Math.sin(timeSec * 3.8) * 0.16
              : Math.sin(timeSec * 1.5) * 0.04;
          tmpQ.setFromEuler(tmpE.set(-armSwing, 0, 0));
          uArmL.quaternion.copy(uArmLBase).multiply(tmpQ);
          tmpQ.setFromEuler(tmpE.set(armSwing, 0, 0));
          uArmR.quaternion.copy(uArmRBase).multiply(tmpQ);

          if (lArmL && lArmLBase && lArmR && lArmRBase) {
            const elbowFlex =
              mode === "walk"
                ? Math.sin(timeSec * 5.8) * 0.22
                : mode === "work"
                ? Math.sin(timeSec * 3.8) * 0.2
                : Math.sin(timeSec * 1.5) * 0.03;
            tmpQ.setFromEuler(tmpE.set(-Math.abs(elbowFlex), 0, 0));
            lArmL.quaternion.copy(lArmLBase).multiply(tmpQ);
            lArmR.quaternion.copy(lArmRBase).multiply(tmpQ);
          }
        }
      };

      onReady({ group: wrapper, mixer, clips, playClip, updatePose });
    },
    undefined,
    () => {
      // Silent fallback
    }
  );
}
