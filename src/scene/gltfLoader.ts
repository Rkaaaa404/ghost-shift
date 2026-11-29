import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

const faceTexCache = new Map<string, THREE.Texture>();
let xbotClipsPromise: Promise<THREE.AnimationClip[]> | null = null;

function getFaceTexture(url: string): THREE.Texture {
  const existing = faceTexCache.get(url);
  if (existing) return existing;
  const tex = texLoader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(1.55, 1.15);
  tex.offset.set(-0.275, -0.075);
  faceTexCache.set(url, tex);
  return tex;
}

function getXbotClips(): Promise<THREE.AnimationClip[]> {
  if (!xbotClipsPromise) {
    xbotClipsPromise = new Promise((resolve) => {
      loader.load(
        "/models/Xbot.glb",
        (gltf) => resolve(gltf.animations ?? []),
        undefined,
        () => resolve([])
      );
    });
  }
  return xbotClipsPromise;
}

function retargetXbotClips(
  sourceClips: THREE.AnimationClip[],
  targetRoot: THREE.Object3D
): THREE.AnimationClip[] {
  const validBones = new Set<string>();
  targetRoot.traverse((obj) => {
    if (obj.name) validBones.add(obj.name);
  });

  return sourceClips.map((clip) => {
    const tracks: THREE.KeyframeTrack[] = [];
    for (const track of clip.tracks) {
      // Keep only quaternion tracks so hip rest-height differences never pop/float
      if (!track.name.endsWith(".quaternion")) continue;
      const cleanName = track.name.replace(/^mixamorig:/, "");
      const boneName = cleanName.split(".")[0];
      if (!validBones.has(boneName)) continue;
      const cloned = track.clone();
      cloned.name = cleanName;
      tracks.push(cloned);
    }
    return new THREE.AnimationClip(clip.name, clip.duration, tracks);
  });
}

export type NPCPoseMode = "idle" | "walk" | "sit" | "work";

export interface LoadedGLB {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationClip[];
  playClip: (nameMatch: RegExp) => void;
  updatePose: (timeSec: number, mode: NPCPoseMode, dt?: number) => void;
  getMixer: () => THREE.AnimationMixer | null;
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
  options?: {
    isCharacter?: boolean;
    seated?: boolean;
    faceTextureUrl?: string;
    retargetXbot?: boolean;
  }
): void {
  const shouldRetargetXbot = options?.retargetXbot ?? /readyplayer/i.test(url);

  loader.load(
    url,
    (gltf) => {
      const root = gltf.scene;
      const replaceFace = Boolean(options?.faceTextureUrl && !shouldRetargetXbot);

      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (!mat) continue;
            if (replaceFace && /^(Eye|Eyebrows)$/i.test(mat.name)) {
              mesh.visible = false;
            }
            if (replaceFace && mat.name === "Skin" && "color" in mat) {
              const std = mat as THREE.MeshStandardMaterial;
              if (options?.faceTextureUrl?.includes("stranger")) {
                std.color.setHex(0xb8bcc2);
              } else {
                std.color.setHex(0xd4ad8c);
              }
            }
            if ("map" in mat && (mat as THREE.MeshStandardMaterial).map) {
              const map = (mat as THREE.MeshStandardMaterial).map!;
              map.magFilter = THREE.NearestFilter;
              map.minFilter = THREE.NearestFilter;
            }
          }
        }
      });

      const clips: THREE.AnimationClip[] = [...(gltf.animations ?? [])];
      let mixer: THREE.AnimationMixer | null =
        clips.length > 0 ? new THREE.AnimationMixer(root) : null;
      let currentAction: THREE.AnimationAction | null = null;
      let hasUsableAnim = clips.some((c) => /idle|walk|run/i.test(c.name));
      let lastRequestedClip: RegExp = /idle|stand|breath|wait/i;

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

      if (options?.isCharacter && !hasUsableAnim && !shouldRetargetXbot) {
        const armFwd = options.seated ? 0.28 : 0.08;
        uArmLBase = aimBoneToward(root, uArmL, lArmL, new THREE.Vector3(0.14, -0.98, armFwd));
        uArmRBase = aimBoneToward(root, uArmR, lArmR, new THREE.Vector3(-0.14, -0.98, armFwd));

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

      // Attach PSX Fears-to-Fathom low-res photorealistic face mask onto Head bone
      if (replaceFace && options?.faceTextureUrl && headBone) {
        root.updateMatrixWorld(true);
        const headWScale = new THREE.Vector3(1, 1, 1);
        const headWQuat = new THREE.Quaternion();
        headBone.getWorldScale(headWScale);
        headBone.getWorldQuaternion(headWQuat);

        const headAnchor = new THREE.Group();
        headAnchor.quaternion.copy(headWQuat).invert();
        headAnchor.scale.set(
          1 / Math.max(0.0001, headWScale.x),
          1 / Math.max(0.0001, headWScale.y),
          1 / Math.max(0.0001, headWScale.z)
        );

        const tex = getFaceTexture(options.faceTextureUrl);
        const headMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.118 * scale, 18, 14),
          new THREE.MeshStandardMaterial({
            map: tex,
            emissiveMap: tex,
            emissive: new THREE.Color(0xffffff),
            emissiveIntensity: 0.22,
            roughness: 0.9,
            metalness: 0.02,
          })
        );
        headMesh.scale.set(0.85, 1.06, 1.06);
        headMesh.position.set(0, 0.044 * scale, 0.056 * scale);
        headMesh.rotation.y = -Math.PI / 2;
        headMesh.castShadow = false;
        headMesh.receiveShadow = false;
        headAnchor.add(headMesh);
        headBone.add(headAnchor);
      }

      const wrapper = new THREE.Group();
      wrapper.add(root);

      const playClip = (nameMatch: RegExp) => {
        lastRequestedClip = nameMatch;
        if (!mixer || clips.length === 0) return;
        const clip = clips.find((c) => nameMatch.test(c.name));
        if (!clip) return;
        const nextAction = mixer.clipAction(clip);
        if (currentAction === nextAction) return;
        currentAction?.fadeOut(0.28);
        nextAction.reset().fadeIn(0.28).play();
        currentAction = nextAction;
      };

      if (shouldRetargetXbot) {
        void getXbotClips().then((xbotClips) => {
          if (xbotClips.length === 0) return;
          const retargeted = retargetXbotClips(xbotClips, root);
          clips.push(...retargeted);
          if (!mixer) mixer = new THREE.AnimationMixer(root);
          hasUsableAnim = true;
          playClip(lastRequestedClip);
        });
      } else if (hasUsableAnim) {
        playClip(/idle|stand|breath|wait/i);
      }

      const tmpQ = new THREE.Quaternion();
      const tmpE = new THREE.Euler();
      let walkBlend = 0;
      let workBlend = 0;
      let stridePhase = Math.random() * Math.PI * 2;

      const updatePose = (timeSec: number, mode: NPCPoseMode, dt = 0.016) => {
        if (hasUsableAnim) {
          if (mode === "walk") playClip(/walk|run/i);
          else if (mode === "work") playClip(/agree|idle/i);
          else playClip(/idle|stand|breath|wait/i);
          return;
        }

        const smooth = Math.min(1, Math.max(0.01, dt * 6.5));
        walkBlend += ((mode === "walk" ? 1 : 0) - walkBlend) * smooth;
        workBlend += ((mode === "work" ? 1 : 0) - workBlend) * smooth;
        if (walkBlend > 0.01) {
          stridePhase += dt * (4.6 + walkBlend * 1.4);
        }

        // Smooth torso twist & subtle breathing
        if (torsoBone && torsoBase) {
          const twist = Math.sin(stridePhase) * 0.075 * walkBlend;
          const lean = workBlend * 0.12 + Math.sin(timeSec * 1.8) * 0.025;
          tmpQ.setFromEuler(tmpE.set(lean, twist, 0));
          torsoBone.quaternion.copy(torsoBase).multiply(tmpQ);
        }

        // Organic head glance & breathing nod
        if (headBone && headBase) {
          tmpE.set(
            workBlend * 0.14 + Math.sin(timeSec * 1.3) * 0.045,
            Math.sin(timeSec * 0.72) * 0.15,
            Math.sin(timeSec * 0.5) * 0.03
          );
          tmpQ.setFromEuler(tmpE);
          headBone.quaternion.copy(headBase).multiply(tmpQ);
        }

        // Smoothly blended hip/knee gait so stopping returns legs seamlessly to neutral
        if (uLegL && uLegLBase && uLegR && uLegRBase) {
          const swing = Math.sin(stridePhase) * 0.38 * walkBlend;
          root.position.y = basePosY + Math.abs(Math.sin(stridePhase)) * 0.026 * walkBlend;

          tmpQ.setFromEuler(tmpE.set(swing, 0, 0));
          uLegL.quaternion.copy(uLegLBase).multiply(tmpQ);
          tmpQ.setFromEuler(tmpE.set(-swing, 0, 0));
          uLegR.quaternion.copy(uLegRBase).multiply(tmpQ);

          if (lLegL && lLegLBase && lLegR && lLegRBase) {
            const kneeL = Math.max(0, -Math.sin(stridePhase)) * 0.54 * walkBlend;
            const kneeR = Math.max(0, Math.sin(stridePhase)) * 0.54 * walkBlend;
            tmpQ.setFromEuler(tmpE.set(kneeL, 0, 0));
            lLegL.quaternion.copy(lLegLBase).multiply(tmpQ);
            tmpQ.setFromEuler(tmpE.set(kneeR, 0, 0));
            lLegR.quaternion.copy(lLegRBase).multiply(tmpQ);
          }
        } else {
          root.position.y = basePosY;
        }

        // Smoothly blended arm & forearm swing
        if (uArmL && uArmLBase && uArmR && uArmRBase) {
          const idleSway = Math.sin(timeSec * 1.5) * 0.035 * (1 - walkBlend) * (1 - workBlend);
          const walkSwing = Math.sin(stridePhase) * 0.32 * walkBlend;
          const workSwing = (-0.34 + Math.sin(timeSec * 3.6) * 0.14) * workBlend;
          const leftArmRot = -walkSwing + workSwing + idleSway;
          const rightArmRot = walkSwing + workSwing - idleSway;

          tmpQ.setFromEuler(tmpE.set(leftArmRot, 0, 0));
          uArmL.quaternion.copy(uArmLBase).multiply(tmpQ);
          tmpQ.setFromEuler(tmpE.set(rightArmRot, 0, 0));
          uArmR.quaternion.copy(uArmRBase).multiply(tmpQ);

          if (lArmL && lArmLBase && lArmR && lArmRBase) {
            const elbowFlex =
              Math.abs(Math.sin(stridePhase)) * 0.22 * walkBlend +
              Math.abs(Math.sin(timeSec * 3.6)) * 0.18 * workBlend +
              0.03 * Math.sin(timeSec * 1.5);
            tmpQ.setFromEuler(tmpE.set(-elbowFlex, 0, 0));
            lArmL.quaternion.copy(lArmLBase).multiply(tmpQ);
            lArmR.quaternion.copy(lArmRBase).multiply(tmpQ);
          }
        }
      };

      onReady({
        group: wrapper,
        mixer,
        clips,
        playClip,
        updatePose,
        getMixer: () => mixer,
      });
    },
    undefined,
    () => {
      // Silent fallback
    }
  );
}
