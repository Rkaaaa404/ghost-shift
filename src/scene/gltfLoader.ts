import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

const faceTexCache = new Map<string, THREE.Texture>();
const gltfPromiseCache = new Map<string, Promise<GLTF>>();
let xbotClipsPromise: Promise<THREE.AnimationClip[]> | null = null;

function loadCachedGLTF(url: string): Promise<GLTF> {
  const existing = gltfPromiseCache.get(url);
  if (existing) return existing;
  const p = new Promise<GLTF>((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
  gltfPromiseCache.set(url, p);
  return p;
}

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

// Eagerly preload Mixamo mocap clips so A-pose never flashes on frame 1
if (typeof window !== "undefined") {
  void getXbotClips();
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

export type NPCPoseMode = "idle" | "walk" | "run" | "sit" | "work";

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

export interface NPCAppearanceOptions {
  skinColor?: number;
  outfitTopColor?: number;
  outfitBottomColor?: number;
  hairColor?: number;
  hideHeadwear?: boolean;
  hideBeard?: boolean;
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
    horrorEntity?: boolean;
    appearance?: NPCAppearanceOptions;
  }
): void {
  const shouldRetargetXbot =
    !options?.seated && (options?.retargetXbot ?? /readyplayer/i.test(url));

  void loadCachedGLTF(url).then((gltf) => {
      const root = SkeletonUtils.clone(gltf.scene);
      const replaceFace = Boolean(options?.faceTextureUrl && !shouldRetargetXbot && !options?.horrorEntity);
      const isHorror = Boolean(options?.horrorEntity);
      const app = options?.appearance;

      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;

          if ((isHorror || app?.hideHeadwear) && /^(Mesh|Headwear)$/i.test(mesh.name)) {
            mesh.visible = false;
            return;
          }
          if ((isHorror || app?.hideBeard) && /beard/i.test(mesh.name)) {
            mesh.visible = false;
            return;
          }

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (let mi = 0; mi < mats.length; mi++) {
            const origMat = mats[mi];
            if (!origMat) continue;
            // Clone material so each NPC keeps independent skin/clothing tinting
            const mat = origMat.clone();
            if (Array.isArray(mesh.material)) mesh.material[mi] = mat;
            else mesh.material = mat;

            if (replaceFace && /^(Eye|Eyebrows)$/i.test(mat.name)) {
              mesh.visible = false;
            }
            if (replaceFace && mat.name === "Skin" && "color" in mat) {
              const std = mat as THREE.MeshStandardMaterial;
              if (app?.skinColor !== undefined) {
                std.color.setHex(app.skinColor);
              } else if (options?.faceTextureUrl?.includes("stranger")) {
                std.color.setHex(0xb8bcc2);
              } else {
                std.color.setHex(0xd4ad8c);
              }
            }
            if (app && !isHorror && "color" in mat) {
              const std = mat as THREE.MeshStandardMaterial;
              if (/headwear/i.test(mat.name) && app.hideHeadwear) {
                mesh.visible = false;
              } else if (/beard/i.test(mat.name) && app.hideBeard) {
                mesh.visible = false;
              } else if (/skin|head|body/i.test(mat.name) && app.skinColor !== undefined) {
                std.color.setHex(app.skinColor);
              } else if (/outfit_top|top|shirt/i.test(mat.name) && app.outfitTopColor !== undefined) {
                std.color.setHex(app.outfitTopColor);
              } else if (/outfit_bottom|bottom|pants/i.test(mat.name) && app.outfitBottomColor !== undefined) {
                std.color.setHex(app.outfitBottomColor);
              } else if (/hair/i.test(mat.name) && app.hairColor !== undefined) {
                std.color.setHex(app.hairColor);
              }
            }
            if (isHorror && "color" in mat) {
              const std = mat as THREE.MeshStandardMaterial;
              if (/headwear/i.test(mat.name)) {
                mesh.visible = false;
              } else if (/outfit_top|outfit_bottom/i.test(mat.name)) {
                const jTex = texLoader.load("/assets/jumpsuit_dirty_tex.png");
                jTex.colorSpace = THREE.SRGBColorSpace;
                jTex.magFilter = THREE.NearestFilter;
                std.map = jTex;
                std.color.setHex(0x6b6e75);
                std.roughness = 0.94;
                std.needsUpdate = true;
              } else if (/skin|body/i.test(mat.name)) {
                const sTex = texLoader.load("/assets/horror_skin_tex.png");
                sTex.colorSpace = THREE.SRGBColorSpace;
                sTex.magFilter = THREE.NearestFilter;
                std.map = sTex;
                std.color.setHex(0x0b0a0e);
                std.roughness = 0.96;
                std.needsUpdate = true;
              } else if (/eye/i.test(mat.name)) {
                std.color.setHex(0xffffff);
                std.emissive.setHex(0xffdddd);
                std.emissiveIntensity = 1.65;
                std.roughness = 0.1;
                std.needsUpdate = true;
              } else if (/teeth/i.test(mat.name)) {
                std.color.setHex(0xfef2f2);
                std.emissive.setHex(0x991b1b);
                std.emissiveIntensity = 0.85;
                std.needsUpdate = true;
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

      const hipsBone = findBone(root, /^(hips|pelvis|mixamorig:?hips)$/i);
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
      const torsoBone = findBone(root, /^(torso|spine1|spine|mixamorig:?spine1)$/i);
      const headBone = findBone(root, /^(head|mixamorig:?head)$/i);

      if (options?.isCharacter && (!hasUsableAnim || options.seated)) {
        const armFwd = options.seated ? 0.36 : isHorror ? 0.52 : 0.08;
        uArmLBase = aimBoneToward(root, uArmL, lArmL, new THREE.Vector3(0.12, isHorror ? -0.65 : -0.94, armFwd));
        uArmRBase = aimBoneToward(root, uArmR, lArmR, new THREE.Vector3(-0.12, isHorror ? -0.65 : -0.94, armFwd));

        lArmLBase = aimBoneToward(
          root,
          lArmL,
          handL,
          new THREE.Vector3(0.06, options.seated ? -0.22 : isHorror ? -0.25 : -0.88, options.seated ? 0.96 : isHorror ? 0.96 : 0.44)
        );
        lArmRBase = aimBoneToward(
          root,
          lArmR,
          handR,
          new THREE.Vector3(-0.06, options.seated ? -0.22 : isHorror ? -0.25 : -0.88, options.seated ? 0.96 : isHorror ? 0.96 : 0.44)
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

      // Anchor seated NPCs by pelvis/hips directly onto the bench cushion (y = 0, z = 0 in slot.root)
      // so forward-extended legs don't shift the torso backward into the booth backrest!
      let basePosY = -scaledBox.min.y;
      let basePosZ = -center.z;
      if (options?.seated && hipsBone) {
        const hipsPos = new THREE.Vector3();
        hipsBone.getWorldPosition(hipsPos);
        basePosY = -hipsPos.y + 0.075 * scale;
        basePosZ = -hipsPos.z;
      }
      root.position.set(-center.x, basePosY, basePosZ);

      // Attach fitted PSX photorealistic face mask onto Head bone (contoured so it doesn't bulge)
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
          new THREE.SphereGeometry(0.104 * scale, 18, 14),
          new THREE.MeshStandardMaterial({
            map: tex,
            emissiveMap: tex,
            emissive: new THREE.Color(0xffffff),
            emissiveIntensity: 0.16,
            roughness: 0.92,
            metalness: 0.02,
          })
        );
        headMesh.scale.set(0.86, 1.02, 0.94);
        headMesh.position.set(0, 0.044 * scale, 0.036 * scale);
        headMesh.rotation.y = -Math.PI / 2;
        headMesh.castShadow = false;
        headMesh.receiveShadow = false;
        headAnchor.add(headMesh);
        headBone.add(headAnchor);
      } else if (isHorror && headBone) {
        // Eerie dark crimson horror uplight + parted shadowed mouth gleam (no artificial cylinder sticks)
        root.updateMatrixWorld(true);
        const headWScale = new THREE.Vector3(1, 1, 1);
        const headWQuat = new THREE.Quaternion();
        headBone.getWorldScale(headWScale);
        headBone.getWorldQuaternion(headWQuat);

        const horrorAnchor = new THREE.Group();
        horrorAnchor.quaternion.copy(headWQuat).invert();
        horrorAnchor.scale.set(
          1 / Math.max(0.0001, headWScale.x),
          1 / Math.max(0.0001, headWScale.y),
          1 / Math.max(0.0001, headWScale.z)
        );
        const rimGlow = new THREE.PointLight(0xdc2626, 2.4, 2.8, 1.8);
        rimGlow.position.set(0, -0.14, 0.28);
        horrorAnchor.add(rimGlow);
        headBone.add(horrorAnchor);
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
          if (mode === "run") playClip(/run/i);
          else if (mode === "walk") playClip(/walk|run/i);
          else if (mode === "work") playClip(/agree|idle/i);
          else playClip(/idle|stand|breath|wait/i);
          if (isHorror && headBone) {
            // Subtle unsettling Silent-Hill head spasm when chasing or lunging
            headBone.rotation.z += Math.sin(timeSec * 21.0) * 0.16;
            headBone.rotation.x += Math.cos(timeSec * 14.0) * 0.08;
          }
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
          const sitReach = mode === "sit" ? Math.sin(timeSec * 1.1) * 0.06 : 0;
          const leftArmRot = -walkSwing + workSwing + idleSway + sitReach;
          const rightArmRot = walkSwing + workSwing - idleSway - sitReach * 0.5;

          tmpQ.setFromEuler(tmpE.set(leftArmRot, 0, 0));
          uArmL.quaternion.copy(uArmLBase).multiply(tmpQ);
          tmpQ.setFromEuler(tmpE.set(rightArmRot, 0, 0));
          uArmR.quaternion.copy(uArmRBase).multiply(tmpQ);

          if (lArmL && lArmLBase && lArmR && lArmRBase) {
            const elbowFlex =
              Math.abs(Math.sin(stridePhase)) * 0.22 * walkBlend +
              Math.abs(Math.sin(timeSec * 3.6)) * 0.18 * workBlend +
              (mode === "sit" ? 0.08 * Math.sin(timeSec * 1.4) : 0.03 * Math.sin(timeSec * 1.5));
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
    () => {
      // Silent fallback
    }
  );
}

export interface RiggedFirstPersonArms {
  root: THREE.Group;
  leftShoulder: THREE.Object3D | null;
  rightShoulder: THREE.Object3D | null;
  updateMotion: (
    timeMs: number,
    isMoving: boolean,
    isSprinting: boolean,
    exhausted: boolean,
    showLeftArm: boolean
  ) => void;
}

/**
 * Loads the real sculpted 3D rigged human arms + articulated fingers from readyplayer.glb
 * so first-person hands & flashlight look like genuine 3D character hands rather than primitives.
 */
export function loadRiggedFirstPersonArms(
  onReady: (rig: RiggedFirstPersonArms) => void
): void {
  void loadCachedGLTF("/models/readyplayer.glb").then(
    (gltf) => {
      try {
      const root = SkeletonUtils.clone(gltf.scene);
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.frustumCulled = false;
          mesh.castShadow = false;
          mesh.receiveShadow = true;

          // Keep only the sculpted 3D skin/hands (Wolf3D_Body) & dark sleeves (Wolf3D_Outfit_Top)
          if (
            /Head|Eye|Teeth|Beard|Bottom|Footwear|^Mesh$/i.test(mesh.name)
          ) {
            mesh.visible = false;
            return;
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (let i = 0; i < mats.length; i++) {
            const mat = mats[i]?.clone();
            if (!mat) continue;
            if (Array.isArray(mesh.material)) mesh.material[i] = mat;
            else mesh.material = mat;
            if ("color" in mat) {
              const std = mat as THREE.MeshStandardMaterial;
              if (/outfit_top/i.test(mat.name)) {
                std.color.setHex(0x1f2937); // Dark graveyard-shift jacket sleeve
                std.roughness = 0.9;
              } else if (/body/i.test(mat.name)) {
                std.color.setHex(0xc69c7e); // Natural warm skin tone
                std.roughness = 0.78;
              }
            }
          }
        }
      });

      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      const scale = size.y > 0.001 ? 1.74 / size.y : 1;
      root.scale.setScalar(scale);

      // Rotate character to face -Z (camera forward) and align shoulders by actual bone position
      const mount = new THREE.Group();
      root.rotation.y = Math.PI;
      mount.add(root);

      const uArmL = findBone(root, /^LeftArm$/i);
      const lArmL = findBone(root, /^LeftForeArm$/i);
      const handL = findBone(root, /^LeftHand$/i);
      const uArmR = findBone(root, /^RightArm$/i);
      const lArmR = findBone(root, /^RightForeArm$/i);
      const handR = findBone(root, /^RightHand$/i);

      mount.updateMatrixWorld(true);
      if (uArmL && uArmR) {
        const pL = new THREE.Vector3();
        const pR = new THREE.Vector3();
        uArmL.getWorldPosition(pL);
        uArmR.getWorldPosition(pR);
        const midY = (pL.y + pR.y) * 0.5;
        const midZ = (pL.z + pR.z) * 0.5;
        root.position.set(0, -0.18 - midY, 0.14 - midZ);
      } else {
        root.position.set(0, -1.52, 0.16);
      }

      // Close-range subtle fill so sculpted 3D hands/sleeves read cleanly in dark horror corridors
      const handLight = new THREE.PointLight(0xe4e4e7, 1.4, 1.8, 1.3);
      handLight.position.set(0, 0.08, -0.2);
      mount.add(handLight);

      // Pose both rigged 3D arms clearly inside camera FOV (hands near y=-0.12, z=-0.42)
      aimBoneToward(mount, uArmL, lArmL, new THREE.Vector3(0.06, 0.08, -0.99));
      aimBoneToward(mount, lArmL, handL, new THREE.Vector3(-0.08, 0.16, -0.98));
      aimBoneToward(mount, uArmR, lArmR, new THREE.Vector3(-0.06, 0.08, -0.99));
      aimBoneToward(mount, lArmR, handR, new THREE.Vector3(0.08, 0.16, -0.98));

      // Rotate right forearm slightly inward so palm cradles the flashlight naturally
      if (handR) handR.rotation.y -= 0.45;
      if (handL) handL.rotation.y += 0.35;

      // Curl articulated fingers naturally (panic reach on left, flashlight grip on right)
      const curlFinger = (prefix: string, amount: number) => {
        for (const digit of ["Index", "Middle", "Ring", "Pinky"]) {
          for (const seg of ["1", "2", "3"]) {
            const b = findBone(root, new RegExp(`^${prefix}${digit}${seg}$`, "i"));
            if (b) b.rotation.z += amount;
          }
        }
        const thumb2 = findBone(root, new RegExp(`^${prefix}Thumb2$`, "i"));
        if (thumb2) thumb2.rotation.x += amount * 0.6;
      };
      curlFinger("LeftHand", -0.45);
      curlFinger("RightHand", -0.85);

      // Attach metallic flashlight cleanly to the real RightHand bone
      if (handR) {
        const metalMat = new THREE.MeshStandardMaterial({
          color: 0x27272a,
          roughness: 0.35,
          metalness: 0.78,
        });
        const flashGroup = new THREE.Group();
        const barrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022 / scale, 0.02 / scale, 0.22 / scale, 12),
          metalMat
        );
        barrel.rotation.x = Math.PI / 2;
        const bezel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03 / scale, 0.022 / scale, 0.05 / scale, 12),
          metalMat
        );
        bezel.rotation.x = Math.PI / 2;
        bezel.position.z = 0.13 / scale;
        const lens = new THREE.Mesh(
          new THREE.CircleGeometry(0.025 / scale, 12),
          new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
        );
        lens.position.z = 0.156 / scale;
        flashGroup.add(barrel, bezel, lens);
        flashGroup.position.set(0.015 / scale, 0.095 / scale, 0.035 / scale);
        flashGroup.rotation.set(Math.PI / 2, 0.1, 0);
        handR.add(flashGroup);
      }

      const lArmBaseY = uArmL ? uArmL.position.y : 0;
      const rArmBaseY = uArmR ? uArmR.position.y : 0;
      const lBaseRot = uArmL ? uArmL.quaternion.clone() : null;
      const rBaseRot = uArmR ? uArmR.quaternion.clone() : null;
      const tmpQ = new THREE.Quaternion();
      const tmpE = new THREE.Euler();

      onReady({
        root: mount,
        leftShoulder: uArmL ?? null,
        rightShoulder: uArmR ?? null,
        updateMotion: (timeMs, isMoving, isSprinting, exhausted, showLeftArm) => {
          if (uArmL) uArmL.scale.setScalar(showLeftArm ? 1 : 0.0001);
          const freq = isSprinting ? 0.017 : 0.008;
          const amp = isMoving ? (isSprinting ? 0.095 : 0.04) : 0.012;
          const tremor = exhausted ? Math.sin(timeMs * 0.065) * 0.035 : 0;
          if (uArmL && lBaseRot) {
            uArmL.position.y = lArmBaseY;
            tmpQ.setFromEuler(tmpE.set(Math.sin(timeMs * freq) * amp + tremor, 0, 0));
            uArmL.quaternion.copy(lBaseRot).multiply(tmpQ);
          }
          if (uArmR && rBaseRot) {
            uArmR.position.y = rArmBaseY;
            tmpQ.setFromEuler(tmpE.set(-Math.sin(timeMs * freq) * amp - tremor * 0.5, 0, 0));
            uArmR.quaternion.copy(rBaseRot).multiply(tmpQ);
          }
        },
      });
      } catch {
        // ignore rig setup failure
      }
    },
    () => {
      // ignore load failure
    }
  );
}
