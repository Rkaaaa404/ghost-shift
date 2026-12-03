import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  breathOffsets,
  buildBoneNameMap,
  canonicalBoneName,
  createGlanceState,
  resolveTrackName,
  stepGlance,
  subtleTint,
  type GlanceState,
  type NpcAppearance,
} from "./characterRig";
import {
  applyRightHandFlashlightGrip,
  collectRightHandBones,
  type GripResult,
} from "./handGrip";

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

const gltfCache = new Map<string, Promise<GLTF | null>>();

/** Parses each model URL once; instances clone the cached scene with SkeletonUtils. */
function getGLTF(url: string): Promise<GLTF | null> {
  let p = gltfCache.get(url);
  if (!p) {
    p = new Promise<GLTF | null>((resolve) => {
      loader.load(url, resolve, undefined, () => resolve(null));
    });
    gltfCache.set(url, p);
  }
  return p;
}

/** Retargeted clips per model URL (shared by every instance of that model). */
const retargetCache = new Map<string, THREE.AnimationClip[]>();
const retargetWarned = new Set<string>();
const horrorTexCache = new Map<string, THREE.Texture>();

const XBOT_URL = "/models/Xbot.glb";
const CLIP_FILTER = /idle|walk|run|agree/i;

// Eagerly preload mocap source and Michelle so A-pose never flashes on frame 1
if (typeof window !== "undefined") {
  void getGLTF(XBOT_URL);
  void getGLTF("/models/Michelle.glb");
}

function getHorrorTexture(url: string): THREE.Texture {
  let tex = horrorTexCache.get(url);
  if (!tex) {
    tex = texLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    horrorTexCache.set(url, tex);
  }
  return tex;
}

function collectCanonicalBones(root: THREE.Object3D): Map<string, THREE.Bone> {
  const bones = new Map<string, THREE.Bone>();
  root.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone || !obj.name) return;
    const c = canonicalBoneName(obj.name);
    if (!bones.has(c)) bones.set(c, obj as THREE.Bone);
  });
  return bones;
}

function boneWorldDir(from: THREE.Object3D, to: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  const a = new THREE.Vector3();
  from.getWorldPosition(a);
  to.getWorldPosition(out);
  return out.sub(a).normalize();
}

/**
 * Temporarily rotates target arms onto the source's rest arm direction (T-pose) when they
 * differ. Returns a restore function that puts the original arm quaternions back.
 */
function alignTargetArms(
  src: Map<string, THREE.Bone>,
  tgt: Map<string, THREE.Bone>,
  targetRoot: THREE.Object3D
): () => void {
  const saved: Array<{ bone: THREE.Bone; q: THREE.Quaternion }> = [];
  const sDir = new THREE.Vector3();
  const tDir = new THREE.Vector3();
  const delta = new THREE.Quaternion();
  const parentQ = new THREE.Quaternion();
  for (const [arm, fore] of [
    ["LeftArm", "LeftForeArm"],
    ["RightArm", "RightForeArm"],
  ] as const) {
    const sArm = src.get(arm);
    const sFore = src.get(fore);
    const tArm = tgt.get(arm);
    const tFore = tgt.get(fore);
    if (!sArm || !sFore || !tArm || !tFore || !tArm.parent) continue;
    boneWorldDir(sArm, sFore, sDir);
    boneWorldDir(tArm, tFore, tDir);
    if (tDir.lengthSq() < 1e-8 || sDir.lengthSq() < 1e-8 || tDir.dot(sDir) >= 0.98) continue;
    saved.push({ bone: tArm, q: tArm.quaternion.clone() });
    delta.setFromUnitVectors(tDir, sDir);
    tArm.parent.getWorldQuaternion(parentQ);
    // local = inv(P) * delta * P * local
    tArm.quaternion.premultiply(parentQ.clone().invert().multiply(delta).multiply(parentQ));
    targetRoot.updateMatrixWorld(true);
  }
  return () => {
    for (const s of saved) s.bone.quaternion.copy(s.q);
    targetRoot.updateMatrixWorld(true);
  };
}

interface BoneRest {
  restWS: THREE.Quaternion;
  restPS: THREE.Quaternion;
  restWT: THREE.Quaternion;
  restPT: THREE.Quaternion;
}

function retargetXbotClips(
  sourceClips: THREE.AnimationClip[],
  sourceRoot: THREE.Object3D,
  targetRoot: THREE.Object3D
): { clips: THREE.AnimationClip[]; coverage: number } {
  const srcBones = collectCanonicalBones(sourceRoot);
  const tgtBones = collectCanonicalBones(targetRoot);
  const map = buildBoneNameMap([...tgtBones.values()].map((b) => b.name));

  sourceRoot.updateMatrixWorld(true);
  targetRoot.updateMatrixWorld(true);
  const restoreArms = alignTargetArms(srcBones, tgtBones, targetRoot);
  // alignTargetArms leaves target world matrices aligned; capture rest world bases now.
  const rests = new Map<string, BoneRest>();
  try {
    for (const [cName, sBone] of srcBones) {
      const tBone = tgtBones.get(cName);
      if (!tBone) continue;
      const rest: BoneRest = {
        restWS: sBone.getWorldQuaternion(new THREE.Quaternion()),
        restPS: sBone.parent
          ? sBone.parent.getWorldQuaternion(new THREE.Quaternion())
          : new THREE.Quaternion(),
        restWT: tBone.getWorldQuaternion(new THREE.Quaternion()),
        restPT: tBone.parent
          ? tBone.parent.getWorldQuaternion(new THREE.Quaternion())
          : new THREE.Quaternion(),
      };
      rests.set(cName, rest);
    }
  } finally {
    restoreArms();
  }

  const qS = new THREE.Quaternion();
  const qT = new THREE.Quaternion();
  const pre = new THREE.Quaternion();
  const post = new THREE.Quaternion();
  const invWS = new THREE.Quaternion();

  let idleTotal = 0;
  let idleResolved = 0;
  const clips: THREE.AnimationClip[] = [];
  for (const clip of sourceClips) {
    if (!CLIP_FILTER.test(clip.name)) continue;
    const isIdle = /idle/i.test(clip.name);
    const tracks: THREE.KeyframeTrack[] = [];
    for (const track of clip.tracks) {
      const isQuat = track.name.endsWith(".quaternion");
      if (isIdle && isQuat) idleTotal++;
      const resolved = resolveTrackName(track.name, map);
      if (!resolved) continue;
      const srcBoneName = track.name.slice(0, track.name.lastIndexOf("."));
      const rest = rests.get(canonicalBoneName(srcBoneName));
      if (!rest) continue;
      if (isIdle) idleResolved++;
      const cloned = track.clone();
      cloned.name = resolved;
      // pre = inv(restPT) * restPS ; post = inv(restWS) * restWT
      pre.copy(rest.restPT).invert().multiply(rest.restPS);
      post.copy(invWS.copy(rest.restWS).invert()).multiply(rest.restWT);
      const v = cloned.values;
      for (let i = 0; i + 3 < v.length; i += 4) {
        qS.set(v[i], v[i + 1], v[i + 2], v[i + 3]);
        qT.copy(pre).multiply(qS).multiply(post).normalize();
        v[i] = qT.x;
        v[i + 1] = qT.y;
        v[i + 2] = qT.z;
        v[i + 3] = qT.w;
      }
      tracks.push(cloned);
    }
    clips.push(new THREE.AnimationClip(clip.name, clip.duration, tracks));
  }
  return { clips, coverage: idleTotal > 0 ? idleResolved / idleTotal : 0 };
}

export type NPCPoseMode = "idle" | "walk" | "run" | "sit" | "work";

export interface LoadedGLB {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationClip[];
  playClip: (nameMatch: RegExp) => void;
  updatePose: (timeSec: number, mode: NPCPoseMode, dt?: number) => void;
  getMixer: () => THREE.AnimationMixer | null;
  /** Live world-space point the NPC may glance at (e.g. camera.position). Horror entities ignore it. */
  setLookTarget: (target: THREE.Vector3 | null) => void;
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

export type { NpcAppearance };
export type NPCAppearanceOptions = NpcAppearance;

let npcInstanceCounter = 0;

export function loadNormalizedGLB(
  url: string,
  targetHeight: number,
  onReady: (loaded: LoadedGLB) => void,
  options?: {
    isCharacter?: boolean;
    seated?: boolean;
    retargetXbot?: boolean;
    horrorEntity?: boolean;
    appearance?: NPCAppearanceOptions;
  }
): void {
  const shouldRetargetXbot =
    !options?.seated && (options?.retargetXbot ?? /readyplayer|michelle/i.test(url));

  void getGLTF(url).then((gltf) => {
    if (!gltf) return;
    const root = cloneSkinned(gltf.scene) as THREE.Group;
    const isHorror = Boolean(options?.horrorEntity);
    const isCharacter = Boolean(options?.isCharacter);
    const app = options?.appearance;

    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = !isCharacter;

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let mi = 0; mi < mats.length; mi++) {
        const origMat = mats[mi];
        if (!origMat) continue;
        // Clone material so each NPC keeps independent skin/clothing tinting
        const mat = origMat.clone();
        if (Array.isArray(mesh.material)) mesh.material[mi] = mat;
        else mesh.material = mat;

        const std = "color" in mat ? (mat as THREE.MeshStandardMaterial) : null;
        const name = mat.name;

        if (isCharacter && (name === "Wolf3D_Eye" || name === "Wolf3D_Teeth")) {
          mesh.castShadow = false;
        }

        if (name === "Wolf3D_Headwear" && (isHorror || app?.hideHeadwear)) {
          mesh.visible = false;
        } else if (name === "Wolf3D_Beard" && (isHorror || app?.hideBeard)) {
          mesh.visible = false;
        } else if (std && isHorror) {
          if (name === "Wolf3D_Outfit_Top" || name === "Wolf3D_Outfit_Bottom") {
            std.map = getHorrorTexture("/assets/jumpsuit_dirty_tex.png");
            std.color.setHex(0x6b6e75);
            std.roughness = 0.94;
            std.needsUpdate = true;
          } else if (name === "Wolf3D_Skin" || name === "Wolf3D_Body") {
            std.map = getHorrorTexture("/assets/horror_skin_tex.png");
            std.color.setHex(0x0b0a0e);
            std.roughness = 0.96;
            std.needsUpdate = true;
          } else if (name === "Wolf3D_Eye") {
            std.color.setHex(0xffffff);
            std.emissive.setHex(0xffdddd);
            std.emissiveIntensity = 1.65;
            std.roughness = 0.1;
            std.needsUpdate = true;
          } else if (name === "Wolf3D_Teeth") {
            std.color.setHex(0xfef2f2);
            std.emissive.setHex(0x991b1b);
            std.emissiveIntensity = 0.85;
            std.needsUpdate = true;
          }
        } else if (std && app) {
          if ((name === "Wolf3D_Skin" || name === "Wolf3D_Body") && app.skinColor !== undefined) {
            std.color.setHex(app.skinColor);
          } else if (name === "Wolf3D_Outfit_Top" && app.outfitTopColor !== undefined) {
            std.color.setHex(app.outfitTopColor);
          } else if (name === "Wolf3D_Outfit_Bottom" && app.outfitBottomColor !== undefined) {
            std.color.setHex(app.outfitBottomColor);
          } else if (name === "Wolf3D_Footwear" && app.footwearColor !== undefined) {
            std.color.setHex(app.footwearColor);
          } else if (name === "Wolf3D_Beard" && app.hairColor !== undefined) {
            std.color.setHex(app.hairColor);
          } else if (name === "Wolf3D_Headwear" && app.headwearColor !== undefined) {
            std.color.setHex(app.headwearColor);
          } else if (name === "Ch03_Body" && app.bodyTint !== undefined) {
            std.color.setHex(subtleTint(app.bodyTint, app.tintStrength ?? 0));
          }
        }

        const m = mat as THREE.MeshStandardMaterial;
        if (isCharacter) {
          const slots = [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap, m.aoMap];
          for (const tex of slots) {
            if (!tex) continue;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.generateMipmaps = true;
          }
          if (m.map) m.map.magFilter = THREE.NearestFilter;
        } else if (m.map) {
          m.map.magFilter = THREE.NearestFilter;
          m.map.minFilter = THREE.NearestFilter;
        }
      }
    });

    const clips: THREE.AnimationClip[] = (gltf.animations ?? []).filter((c) =>
      CLIP_FILTER.test(c.name)
    );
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

    // Anchor seated NPCs by pelvis/hips directly onto the bench cushion (y = 0 in slot.root space)
    let basePosY = -scaledBox.min.y;
    if (options?.seated && hipsBone) {
      const hipsPos = new THREE.Vector3();
      hipsBone.getWorldPosition(hipsPos);
      basePosY = -hipsPos.y + 0.075 * scale;
    }
    root.position.set(-center.x, basePosY, -center.z);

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

    const animatedBones = new Set<string>();
    const collectAnimated = () => {
      animatedBones.clear();
      for (const c of clips) {
        for (const t of c.tracks) {
          const dot = t.name.lastIndexOf(".");
          if (dot > 0) animatedBones.add(t.name.slice(0, dot));
        }
      }
    };
    collectAnimated();

    if (shouldRetargetXbot) {
      void getGLTF(XBOT_URL).then((xbot) => {
        if (!xbot) return;
        let retargeted = retargetCache.get(url);
        if (!retargeted) {
          const result = retargetXbotClips(xbot.animations ?? [], xbot.scene, root);
          if (result.coverage < 0.5) {
            if (!retargetWarned.has(url)) {
              retargetWarned.add(url);
              console.warn(
                `[gltfLoader] Xbot retarget coverage ${(result.coverage * 100).toFixed(0)}% for ${url}; using procedural pose`
              );
            }
            retargeted = [];
          } else {
            retargeted = result.clips;
          }
          retargetCache.set(url, retargeted);
        }
        if (retargeted.length === 0) return;
        clips.push(...retargeted);
        collectAnimated();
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
    const animHeadBase = headBone ? headBone.quaternion.clone() : null;

    // Natural idle layer (glance + breath). Temporaries are reused: no per-frame allocation in this code.
    const spine1Bone = findBone(root, /^(mixamorig:?)?spine1$/i);
    const spine2Bone = findBone(root, /^(mixamorig:?)?spine2$/i);
    const spine1Base = spine1Bone ? spine1Bone.quaternion.clone() : null;
    const spine2Base = spine2Bone ? spine2Bone.quaternion.clone() : null;
    const seed = ++npcInstanceCounter * 37 + 11;
    let glance: GlanceState = createGlanceState(seed);
    let lookTarget: THREE.Vector3 | null = null;
    let lastLayerTime = Number.NaN;
    const tmpTarget = new THREE.Vector3();
    const tmpHead = new THREE.Vector3();
    const glanceInput = {
      timeSec: 0,
      dt: 0,
      player: { yaw: 0, pitch: 0, dist: 0 } as { yaw: number; pitch: number; dist: number } | null,
    };
    const playerDir = glanceInput.player!;

    const setLookTarget = (target: THREE.Vector3 | null) => {
      lookTarget = isHorror ? null : target;
    };

    const stepGlanceState = (timeSec: number, dt: number) => {
      if (lookTarget && headBone && !isHorror) {
        headBone.getWorldPosition(tmpHead);
        const dist = tmpHead.distanceTo(lookTarget);
        root.worldToLocal(tmpHead);
        root.worldToLocal(tmpTarget.copy(lookTarget));
        tmpTarget.sub(tmpHead);
        const horiz = Math.hypot(tmpTarget.x, tmpTarget.z);
        playerDir.yaw = Math.atan2(tmpTarget.x, tmpTarget.z);
        playerDir.pitch = Math.atan2(tmpTarget.y, horiz);
        playerDir.dist = dist;
        glanceInput.player = playerDir;
      } else {
        glanceInput.player = null;
      }
      glanceInput.timeSec = timeSec;
      glanceInput.dt = dt;
      glance = stepGlance(glance, glanceInput);
    };

    const layerBone = (
      bone: THREE.Object3D | undefined,
      base: THREE.Quaternion | null,
      x: number,
      y: number
    ) => {
      if (!bone) return;
      // Mixer output already overwrote animated bones this frame; others are reset from base.
      if (!animatedBones.has(bone.name) && base) bone.quaternion.copy(base);
      tmpQ.setFromEuler(tmpE.set(x, y, 0));
      bone.quaternion.multiply(tmpQ);
    };

    const updatePose = (timeSec: number, mode: NPCPoseMode, dt = 0.016) => {
      if (hasUsableAnim) {
        if (mode === "run") playClip(/run/i);
        else if (mode === "walk") playClip(/walk|run/i);
        else if (mode === "work") playClip(/agree|idle/i);
        else playClip(/idle|stand|breath|wait/i);
        if (isHorror && headBone) {
          // Bounded unsettling Silent-Hill head twitch without unbounded += accumulation
          const baseQ = animHeadBase ?? headBone.quaternion;
          tmpQ.setFromEuler(
            tmpE.set(
              Math.cos(timeSec * 14.0) * 0.14,
              Math.sin(timeSec * 9.0) * 0.1,
              Math.sin(timeSec * 21.0) * 0.24
            )
          );
          headBone.quaternion.copy(baseQ).multiply(tmpQ);
        } else if (!isHorror) {
          if (lastLayerTime === timeSec) return;
          lastLayerTime = timeSec;
          stepGlanceState(timeSec, dt);
          const breath = breathOffsets(timeSec, seed, mode === "sit");
          layerBone(headBone, animHeadBase, glance.pitch, glance.yaw);
          layerBone(spine1Bone, spine1Base, breath.spine1, 0);
          layerBone(spine2Bone, spine2Base, breath.spine2, 0);
        }
        return;
      }

      stepGlanceState(timeSec, dt);
      const breath = breathOffsets(timeSec, seed, mode === "sit");

      const smooth = Math.min(1, Math.max(0.01, dt * 6.5));
      walkBlend += ((mode === "walk" ? 1 : 0) - walkBlend) * smooth;
      workBlend += ((mode === "work" ? 1 : 0) - workBlend) * smooth;
      if (walkBlend > 0.01) {
        stridePhase += dt * (4.6 + walkBlend * 1.4);
      }

      // Smooth torso twist & subtle breathing
      if (torsoBone && torsoBase) {
        const twist = Math.sin(stridePhase) * 0.075 * walkBlend;
        const lean = workBlend * 0.12 + breath.spine1;
        tmpQ.setFromEuler(tmpE.set(lean, twist, 0));
        torsoBone.quaternion.copy(torsoBase).multiply(tmpQ);
      }

      // Organic head glance & breathing nod
      if (headBone && headBase) {
        tmpE.set(
          workBlend * 0.14 + Math.sin(timeSec * 1.3) * 0.045 + glance.pitch,
          glance.yaw,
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
        const sitReach = mode === "sit" ? Math.sin(timeSec * 1.1) * 0.02 : 0;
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
            (mode === "sit" ? 0.03 * Math.sin(timeSec * 1.4) : 0.03 * Math.sin(timeSec * 1.5));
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
      setLookTarget,
    });
  });
}

export interface PropCrop {
  maxAbsX: number;
  maxAbsZ: number;
}

const MIN_CROPPED_TRIANGLES = 30;

/**
 * Loads a static prop and drops every triangle that has a vertex outside the crop
 * box (|x| > maxAbsX or |z| > maxAbsZ, geometry space), then normalizes it like
 * loadNormalizedGLB (scale to targetHeight, min.y -> 0, XZ recentred).
 * If fewer than 30 triangles remain, warns once and never calls onReady.
 */
export function loadCroppedPropGLB(
  url: string,
  targetHeight: number,
  crop: PropCrop,
  onReady: (group: THREE.Group) => void
): void {
  loader.load(
    url,
    (gltf) => {
      const root = gltf.scene;
      let keptTriangles = 0;

      root.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        const geo = mesh.geometry;
        const pos = geo.getAttribute("position");
        if (!pos) return;

        const inside = (vi: number): boolean =>
          Math.abs(pos.getX(vi)) <= crop.maxAbsX && Math.abs(pos.getZ(vi)) <= crop.maxAbsZ;

        const srcIndex = geo.getIndex();
        const triCount = srcIndex ? Math.floor(srcIndex.count / 3) : Math.floor(pos.count / 3);
        const kept: number[] = [];
        for (let i = 0; i < triCount; i++) {
          const a = srcIndex ? srcIndex.getX(i * 3) : i * 3;
          const b = srcIndex ? srcIndex.getX(i * 3 + 1) : i * 3 + 1;
          const c = srcIndex ? srcIndex.getX(i * 3 + 2) : i * 3 + 2;
          if (inside(a) && inside(b) && inside(c)) kept.push(a, b, c);
        }
        keptTriangles += kept.length / 3;

        geo.setIndex(kept);
        geo.computeBoundingBox();
        geo.computeBoundingSphere();

        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          const map = (mat as THREE.MeshStandardMaterial | undefined)?.map;
          if (map) {
            map.magFilter = THREE.NearestFilter;
            map.minFilter = THREE.NearestFilter;
          }
        }
      });

      if (keptTriangles < MIN_CROPPED_TRIANGLES) {
        console.warn("[props] crop removed mesh", url);
        return;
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
      root.position.set(-center.x, -scaledBox.min.y, -center.z);

      const wrapper = new THREE.Group();
      wrapper.add(root);
      onReady(wrapper);
    },
    undefined,
    () => {
      // Silent fallback: the procedural prop stays.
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
    showLeftArm: boolean,
    opts?: { externalSway?: boolean }
  ) => void;
}

/**
 * Loads the real sculpted 3D rigged human arms + articulated fingers from readyplayer.glb
 * so first-person hands & flashlight look like genuine 3D character hands rather than primitives.
 */
export function loadRiggedFirstPersonArms(
  onReady: (rig: RiggedFirstPersonArms) => void
): void {
  loader.load(
    "/models/readyplayer.glb",
    (gltf) => {
      const root = gltf.scene;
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

      // Rotate character to face -Z (camera forward) and tuck shoulders just behind/below camera
      const mount = new THREE.Group();
      root.rotation.y = Math.PI;
      root.position.set(0, -1.52, 0.24);
      mount.add(root);

      const uArmL = findBone(root, /^LeftArm$/i);
      const lArmL = findBone(root, /^LeftForeArm$/i);
      const handL = findBone(root, /^LeftHand$/i);
      const uArmR = findBone(root, /^RightArm$/i);
      const lArmR = findBone(root, /^RightForeArm$/i);
      const handR = findBone(root, /^RightHand$/i);

      // Pose both rigged 3D arms forward into camera view
      aimBoneToward(mount, uArmL, lArmL, new THREE.Vector3(0.24, -0.14, -0.96));
      aimBoneToward(mount, lArmL, handL, new THREE.Vector3(-0.16, 0.14, -0.97));
      aimBoneToward(mount, uArmR, lArmR, new THREE.Vector3(-0.22, -0.12, -0.97));
      aimBoneToward(mount, lArmR, handR, new THREE.Vector3(0.14, 0.16, -0.98));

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

      // Metres-based flashlight (barrel along +Z); `div` converts to bone-local units for the legacy path.
      const buildFlashlightMeshes = (div: number): THREE.Group => {
        const metalMat = new THREE.MeshStandardMaterial({
          color: 0x27272a,
          roughness: 0.35,
          metalness: 0.78,
        });
        const g = new THREE.Group();
        const barrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022 / div, 0.02 / div, 0.22 / div, 12),
          metalMat
        );
        barrel.rotation.x = Math.PI / 2;
        const bezel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03 / div, 0.022 / div, 0.05 / div, 12),
          metalMat
        );
        bezel.rotation.x = Math.PI / 2;
        bezel.position.z = 0.13 / div;
        const lens = new THREE.Mesh(
          new THREE.CircleGeometry(0.025 / div, 12),
          new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
        );
        lens.position.z = 0.156 / div;
        g.add(barrel, bezel, lens);
        return g;
      };

      // Right hand: geometric grip solver (axis-agnostic); legacy curl + transform if it cannot run.
      const bones = collectRightHandBones(root, (re) => findBone(root, re));
      const grip: GripResult = bones
        ? applyRightHandFlashlightGrip(mount, bones, buildFlashlightMeshes(1))
        : { ok: false, reason: "bones", tipGaps: {} };
      if (!grip.ok && handR) {
        curlFinger("RightHand", -0.85);
        const legacy = buildFlashlightMeshes(scale);
        legacy.position.set(0, 0.08 / scale, 0.02 / scale);
        legacy.rotation.set(Math.PI / 2, 0, 0);
        handR.add(legacy);
      }
      if (new URLSearchParams(window.location.search).get("debugGrip") === "1") {
        console.info("[grip]", grip);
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
        updateMotion: (timeMs, isMoving, isSprinting, exhausted, showLeftArm, opts) => {
          if (uArmL) uArmL.scale.setScalar(showLeftArm ? 1 : 0.0001);
          const freq = isSprinting ? 0.017 : 0.008;
          const amp = opts?.externalSway ? 0 : isMoving ? (isSprinting ? 0.095 : 0.04) : 0.012;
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
    },
    undefined,
    () => {
      // ignore load failure
    }
  );
}
