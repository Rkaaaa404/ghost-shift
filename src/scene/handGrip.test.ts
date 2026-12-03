import { readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  FINGER_NAMES,
  GRIP,
  applyRightHandFlashlightGrip,
  collectRightHandBones,
  distanceToAxis,
  type FingerName,
  type RightHandBones,
} from "./handGrip";

interface Rig {
  mount: THREE.Group;
  bones: RightHandBones;
  flash: THREE.Group;
  all: THREE.Bone[];
}

function bone(name: string, pos: THREE.Vector3, parent: THREE.Object3D, all: THREE.Bone[]): THREE.Bone {
  const b = new THREE.Bone();
  b.name = name;
  b.position.copy(pos);
  parent.add(b);
  all.push(b);
  return b;
}

/** Synthetic right hand: identity local rotations, fingers along -Z, palm facing -Y (not RPM axes). */
function buildRig(): Rig {
  const mount = new THREE.Group();
  const all: THREE.Bone[] = [];
  const foreArm = bone("RightForeArm", new THREE.Vector3(0.02, -0.02, 0.25), mount, all);
  const hand = bone("RightHand", new THREE.Vector3(-0.02, 0.02, -0.25), foreArm, all);

  const knuckles: Record<FingerName, [number, number, number]> = {
    Index: [-0.03, 0, -0.095],
    Middle: [-0.008, 0, -0.1],
    Ring: [0.012, 0, -0.095],
    Pinky: [0.032, 0, -0.085],
  };
  for (const name of FINGER_NAMES) {
    const k = (name === "Pinky" ? 0.8 : 1) as number;
    const lens = [0.045 * k, 0.028 * k, 0.024 * k, 0.022 * k];
    const [x, y, z] = knuckles[name];
    let parent: THREE.Object3D = bone(`RightHand${name}1`, new THREE.Vector3(x, y, z), hand, all);
    for (let i = 1; i < 4; i++) {
      parent = bone(`RightHand${name}${i + 1}`, new THREE.Vector3(0, 0, -(lens[i - 1] as number)), parent, all);
    }
  }
  const dir = new THREE.Vector3(-0.6, 0, -0.8);
  const tl = [0.035, 0.03, 0.025];
  let tp: THREE.Object3D = bone("RightHandThumb1", new THREE.Vector3(-0.03, -0.012, -0.03), hand, all);
  for (let i = 1; i < 4; i++) {
    tp = bone(`RightHandThumb${i + 1}`, dir.clone().multiplyScalar(tl[i - 1] as number), tp, all);
  }

  mount.updateMatrixWorld(true);
  const find = (re: RegExp): THREE.Object3D | undefined => {
    let found: THREE.Object3D | undefined;
    mount.traverse((o) => {
      if (!found && re.test(o.name)) found = o;
    });
    return found;
  };
  const bones = collectRightHandBones(mount, find);
  if (!bones) throw new Error("synthetic rig incomplete");
  return { mount, bones, flash: new THREE.Group(), all };
}

const world = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());

describe("handGrip (R2)", () => {
  it("R2.1/R2.2: tips land in the band on the barrel and the thumb opposes the palm", () => {
    const rig = buildRig();
    const res = applyRightHandFlashlightGrip(rig.mount, rig.bones, rig.flash);
    expect(res.reason).toBeUndefined();
    expect(res.ok).toBe(true);
    expect(Object.keys(res.tipGaps).sort()).toEqual(["Index", "Middle", "Pinky", "Ring", "Thumb"]);
    for (const gap of Object.values(res.tipGaps)) {
      expect(gap).toBeGreaterThanOrEqual(GRIP.TIP_BAND[0]);
      expect(gap).toBeLessThanOrEqual(GRIP.TIP_BAND[1]);
    }
    expect(res.thumbOppositePalm).toBe(true);
  });

  it("R2.3: flashlight is attached to the hand and keeps its mount-space transform", () => {
    const rig = buildRig();
    const res = applyRightHandFlashlightGrip(rig.mount, rig.bones, rig.flash);
    expect(rig.flash.parent).toBe(rig.bones.hand);
    rig.mount.updateMatrixWorld(true);
    expect(world(rig.flash).distanceTo(res.center as THREE.Vector3)).toBeLessThan(1e-5);
  });

  it("R2.2: no intermediate finger joint penetrates the barrel", () => {
    const rig = buildRig();
    const res = applyRightHandFlashlightGrip(rig.mount, rig.bones, rig.flash);
    const { axis, center } = res;
    expect(res.ok).toBe(true);
    const min = GRIP.BARREL_RADIUS + GRIP.FINGER_PAD - 0.006;
    rig.mount.updateMatrixWorld(true);
    for (const name of FINGER_NAMES) {
      for (const i of [1, 2]) {
        const joint = rig.bones.fingers[name][i] as THREE.Object3D;
        expect(distanceToAxis(world(joint), center as THREE.Vector3, axis as THREE.Vector3)).toBeGreaterThanOrEqual(min);
      }
    }
  });

  it("R2.4: lens points forward and sits at least 0.15 m from the mount origin", () => {
    const rig = buildRig();
    const res = applyRightHandFlashlightGrip(rig.mount, rig.bones, rig.flash);
    const axis = res.axis as THREE.Vector3;
    expect(axis.dot(new THREE.Vector3(0, 0, -1))).toBeGreaterThanOrEqual(0.5);
    expect(res.lensDistance).toBeGreaterThanOrEqual(0.15);
    // Cross-check against the actual attached lens position.
    const lens = new THREE.Vector3(0, 0, 0.156);
    rig.mount.updateMatrixWorld(true);
    expect(rig.flash.localToWorld(lens).length()).toBeGreaterThanOrEqual(0.15);
  });

  it("R2.5: a missing bone returns ok:false and restores every bone quaternion", () => {
    const rig = buildRig();
    const before = rig.all.map((b) => b.quaternion.clone());
    const ring = rig.bones.fingers.Ring;
    const broken: RightHandBones = {
      ...rig.bones,
      fingers: { ...rig.bones.fingers, Ring: [ring[0], ring[1], undefined, ring[3]] },
    };
    const res = applyRightHandFlashlightGrip(rig.mount, broken, rig.flash);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain("RightHandRing3");
    expect(rig.flash.parent).toBeNull();
    rig.all.forEach((b, i) => expect(b.quaternion.equals(before[i] as THREE.Quaternion)).toBe(true));
  });

  it("R2.5: collectRightHandBones returns null when a bone is absent", () => {
    const rig = buildRig();
    const find = (re: RegExp): THREE.Object3D | undefined =>
      re.test("RightHandRing3") ? undefined : rig.all.find((b) => re.test(b.name));
    expect(collectRightHandBones(rig.mount, find)).toBeNull();
  });

  it("R2.5: a solver failure after posing restores bones (unreachable barrel)", () => {
    const rig = buildRig();
    const before = rig.all.map((b) => b.quaternion.clone());
    // Collapse the fingers' reach so contact is impossible.
    for (const name of FINGER_NAMES) {
      for (let i = 1; i < 4; i++) (rig.bones.fingers[name][i] as THREE.Object3D).position.set(0, 0, -0.0005);
    }
    const res = applyRightHandFlashlightGrip(rig.mount, rig.bones, rig.flash);
    expect(res.ok).toBe(false);
    rig.all.forEach((b, i) => expect(b.quaternion.equals(before[i] as THREE.Quaternion)).toBe(true));
    expect(rig.flash.parent).toBeNull();
  });

  it("is deterministic: identical rigs give bit-identical quaternions", () => {
    const a = buildRig();
    const b = buildRig();
    applyRightHandFlashlightGrip(a.mount, a.bones, a.flash);
    applyRightHandFlashlightGrip(b.mount, b.bones, b.flash);
    a.all.forEach((bn, i) => {
      const o = (b.all[i] as THREE.Bone).quaternion;
      expect([bn.quaternion.x, bn.quaternion.y, bn.quaternion.z, bn.quaternion.w]).toEqual([o.x, o.y, o.z, o.w]);
    });
  });

  it("diagnoses real readyplayer.glb arm rig with loadRiggedFirstPersonArms pose", () => {
    const buf = readFileSync("public/models/readyplayer.glb");
    const len = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + len).toString("utf8")) as {
      scene?: number;
      scenes: Array<{ nodes: number[] }>;
      nodes: Array<{ name?: string; translation?: number[]; rotation?: number[]; scale?: number[]; children?: number[] }>;
    };
    const objs = gltf.nodes.map((n) => {
      const o = new THREE.Object3D();
      o.name = n.name ?? "";
      if (n.translation) o.position.fromArray(n.translation);
      if (n.rotation) o.quaternion.fromArray(n.rotation);
      if (n.scale) o.scale.fromArray(n.scale);
      return o;
    });
    gltf.nodes.forEach((n, i) => {
      for (const c of n.children ?? []) objs[i]?.add(objs[c] as THREE.Object3D);
    });
    const root = new THREE.Group();
    for (const r of gltf.scenes[gltf.scene ?? 0]?.nodes ?? []) root.add(objs[r] as THREE.Object3D);
    root.rotation.y = Math.PI;
    const mount = new THREE.Group();
    mount.add(root);
    const find = (re: RegExp): THREE.Object3D | undefined => {
      let out: THREE.Object3D | undefined;
      mount.traverse((o) => { if (!out && re.test(o.name)) out = o; });
      return out;
    };
    const aim = (bone: THREE.Object3D | undefined, child: THREE.Object3D | undefined, desired: THREE.Vector3) => {
      if (!bone || !child || !bone.parent) return;
      mount.updateMatrixWorld(true);
      const pB = bone.getWorldPosition(new THREE.Vector3());
      const pC = child.getWorldPosition(new THREE.Vector3());
      const cur = pC.sub(pB).normalize();
      const rq = new THREE.Quaternion();
      mount.getWorldQuaternion(rq);
      const des = desired.clone().normalize().applyQuaternion(rq);
      const wd = new THREE.Quaternion().setFromUnitVectors(cur, des);
      const pq = new THREE.Quaternion();
      bone.parent.getWorldQuaternion(pq);
      bone.quaternion.premultiply(pq.clone().invert().multiply(wd).multiply(pq));
    };
    const uArmR = find(/^RightArm$/i);
    const lArmR = find(/^RightForeArm$/i);
    const handR = find(/^RightHand$/i);
    mount.updateMatrixWorld(true);
    if (uArmR) root.position.set(0, -0.18 - uArmR.getWorldPosition(new THREE.Vector3()).y, 0.14 - uArmR.getWorldPosition(new THREE.Vector3()).z);
    aim(uArmR, lArmR, new THREE.Vector3(-0.22, -0.12, -0.97));
    aim(lArmR, handR, new THREE.Vector3(0.14, 0.16, -0.98));

    const bones = collectRightHandBones(root, find);
    expect(bones).not.toBeNull();
    const res = applyRightHandFlashlightGrip(mount, bones!, new THREE.Group());
    console.info("REAL_RPM_GRIP:", JSON.stringify(res));
    expect(res.ok).toBe(true);
  });
});
