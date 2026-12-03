import * as THREE from "three";

/**
 * Axis-agnostic right-hand flashlight grip solver (design §2.2).
 * Runs once at load. The mount is expected to be at identity and not yet parented,
 * so world space equals mount space (metres).
 */

export const GRIP = {
  BARREL_RADIUS: 0.021,
  FINGER_PAD: 0.009,
  PALM_PAD: 0.014,
  TIP_BAND: [0.024, 0.04] as const,
  PALM_INWARD_DEG: 55,
  MAX_ROLL_DEG: 75,
  AXIS_FORWARD_WEIGHT: 14,
  LENS_SHIFT: 0.035,
  MAX_CURL_RAD: 1.9,
  MARCH_STEP_RAD: 0.05,
  BISECT_ITERS: 10,
  SEGMENT_WEIGHTS: [1.0, 1.1, 0.8] as const,
  THUMB_SEGMENT_WEIGHTS: [0.35, 1.0, 0.9] as const,
  THUMB_AIM_BIAS: 2.0,
  JOINT_CLEARANCE_SLACK: 0.006,
  /** Curl-plane tilts (degrees about the finger direction) tried in order when the nominal curl fails. */
  CURL_TILTS_DEG: [0, 10, -10, 20, -20, 30, -30, 40, -40, 50, -50, 60, -60] as const,
} as const;

/** Distance from the lens centre to the flashlight origin along its axis. */
const LENS_OFFSET = 0.156;
const MIN_LENS_DISTANCE = 0.15;
const MIN_FORWARD_DOT = 0.5;
const EPS = 1e-6;

export const FINGER_NAMES = ["Index", "Middle", "Ring", "Pinky"] as const;
export type FingerName = (typeof FINGER_NAMES)[number];
export type DigitName = FingerName | "Thumb";

type MaybeBone = THREE.Object3D | undefined;

/** Bones per digit: segments 1..3 followed by the end bone (4). Entries may be undefined when absent. */
export interface RightHandBones {
  hand: MaybeBone;
  foreArm: MaybeBone;
  fingers: Record<FingerName, readonly MaybeBone[]>;
  thumb: readonly MaybeBone[];
}

export interface GripResult {
  ok: boolean;
  reason?: string;
  /** Tip-to-barrel-axis distance per digit (metres). */
  tipGaps: Record<string, number>;
  axis?: THREE.Vector3;
  center?: THREE.Vector3;
  lensDistance?: number;
  thumbOppositePalm?: boolean;
}

/** Collects all required right-hand bones, or returns null when any is missing. */
export function collectRightHandBones(
  root: THREE.Object3D,
  find: (re: RegExp) => THREE.Object3D | undefined
): RightHandBones | null {
  const named = (name: string): MaybeBone => find(new RegExp(`^${name}$`, "i"));
  const chain = (digit: string): MaybeBone[] => [1, 2, 3, 4].map((i) => named(`RightHand${digit}${i}`));
  void root;
  const bones: RightHandBones = {
    hand: named("RightHand"),
    foreArm: named("RightForeArm"),
    fingers: {
      Index: chain("Index"),
      Middle: chain("Middle"),
      Ring: chain("Ring"),
      Pinky: chain("Pinky"),
    },
    thumb: chain("Thumb"),
  };
  return missingBoneName(bones) === null ? bones : null;
}

function missingBoneName(bones: RightHandBones): string | null {
  if (!bones.hand) return "RightHand";
  if (!bones.foreArm) return "RightForeArm";
  for (const name of FINGER_NAMES) {
    const c = bones.fingers[name];
    for (let i = 0; i < 4; i++) if (!c[i]) return `RightHand${name}${i + 1}`;
  }
  for (let i = 0; i < 4; i++) if (!bones.thumb[i]) return `RightHandThumb${i + 1}`;
  return null;
}

export function distanceToAxis(p: THREE.Vector3, center: THREE.Vector3, axis: THREE.Vector3): number {
  const d = p.clone().sub(center);
  const along = d.dot(axis);
  return d.addScaledVector(axis, -along).length();
}

function wp(o: THREE.Object3D): THREE.Vector3 {
  return o.getWorldPosition(new THREE.Vector3());
}

function invalid(v: THREE.Vector3): boolean {
  return !Number.isFinite(v.x + v.y + v.z) || v.length() < EPS;
}

class GripError extends Error {}

function need(v: THREE.Vector3, what: string): THREE.Vector3 {
  if (invalid(v)) throw new GripError(`degenerate:${what}`);
  return v.normalize();
}

/** Rotates `bone` about a world-space axis by `angle` (parent-space conjugation). */
function rotateAboutWorldAxis(bone: THREE.Object3D, worldAxis: THREE.Vector3, angle: number): void {
  const parentQ = new THREE.Quaternion();
  if (bone.parent) bone.parent.getWorldQuaternion(parentQ);
  const world = new THREE.Quaternion().setFromAxisAngle(worldAxis, angle);
  const local = parentQ.clone().invert().multiply(world).multiply(parentQ);
  bone.quaternion.premultiply(local);
}

interface Chain {
  segs: THREE.Object3D[];
  tip: THREE.Object3D;
  base: THREE.Quaternion[];
  localAxis: THREE.Vector3[];
  weights: readonly number[];
}

function makeChain(
  bones: readonly MaybeBone[],
  worldAxis: THREE.Vector3,
  weights: readonly number[]
): Chain {
  const segs = [bones[0], bones[1], bones[2]] as THREE.Object3D[];
  const tip = bones[3] as THREE.Object3D;
  const base = segs.map((b) => b.quaternion.clone());
  const localAxis = segs.map((b) => {
    const pq = new THREE.Quaternion();
    if (b.parent) b.parent.getWorldQuaternion(pq);
    return worldAxis.clone().applyQuaternion(pq.invert()).normalize();
  });
  return { segs, tip, base, localAxis, weights };
}

function setCurl(chain: Chain, theta: number): void {
  const q = new THREE.Quaternion();
  for (let i = 0; i < chain.segs.length; i++) {
    const seg = chain.segs[i] as THREE.Object3D;
    q.setFromAxisAngle(chain.localAxis[i] as THREE.Vector3, theta * (chain.weights[i] ?? 1));
    seg.quaternion.copy(q).multiply(chain.base[i] as THREE.Quaternion);
  }
  (chain.segs[0] as THREE.Object3D).updateMatrixWorld(true);
}

/** First-contact march then bisection. Returns the solved angle, or null if the barrel is never reached. */
function solveCurl(chain: Chain, center: THREE.Vector3, axis: THREE.Vector3): number | null {
  const target = GRIP.BARREL_RADIUS + GRIP.FINGER_PAD;
  const f = (theta: number): number => {
    setCurl(chain, theta);
    return distanceToAxis(wp(chain.tip), center, axis) - target;
  };
  // A tip that starts inside the contact radius (an extended finger crossing the barrel line)
  // must first curl out of it, so the solved contact is the wrapping crossing, not the rest pose.
  let outside = f(0) > 0;
  let lo = 0;
  let hi = -1;
  let bestT = 0;
  let bestF = Number.POSITIVE_INFINITY;
  for (let t = GRIP.MARCH_STEP_RAD; t <= GRIP.MAX_CURL_RAD + EPS; t += GRIP.MARCH_STEP_RAD) {
    const v = f(t);
    if (v > 0) {
      outside = true;
      lo = t;
      if (v < bestF) {
        bestF = v;
        bestT = t;
      }
    } else if (outside) {
      hi = t;
      break;
    }
  }
  if (hi < 0) {
    // Grazing pass: the tip never crosses the contact radius. Accept the closest approach
    // when it still lies inside the tip band; otherwise report no contact.
    if (bestF + target <= GRIP.TIP_BAND[1]) {
      setCurl(chain, bestT);
      return bestT;
    }
    setCurl(chain, 0);
    return null;
  }
  for (let i = 0; i < GRIP.BISECT_ITERS; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) <= 0) hi = mid;
    else lo = mid;
  }
  setCurl(chain, hi);
  return hi;
}

interface GripSolution {
  center: THREE.Vector3;
  lensDistance: number;
  tipGaps: Record<string, number>;
}

/** Wraps all four fingers and the thumb around a barrel at `center`; throws GripError on any violation. */
function wrapDigits(
  bones: RightHandBones,
  center: THREE.Vector3,
  axis: THREE.Vector3,
  n: THREE.Vector3
): GripSolution {
  const tipGaps: Record<string, number> = {};
  const lensDistance = center.clone().addScaledVector(axis, LENS_OFFSET).length();
  if (!(lensDistance >= MIN_LENS_DISTANCE)) throw new GripError("lensTooClose");

  const [bandLo, bandHi] = GRIP.TIP_BAND;
  const minJoint = GRIP.BARREL_RADIUS + GRIP.FINGER_PAD - GRIP.JOINT_CLEARANCE_SLACK;
  for (const name of FINGER_NAMES) {
    const b = bones.fingers[name];
    const b1 = b[0] as THREE.Object3D;
    const b2 = b[1] as THREE.Object3D;
    const dir = need(wp(b2).sub(wp(b1)), `${name}Dir`);
    const c0 = need(dir.clone().cross(n), `${name}Curl`);
    // Nominal palm-ward curl first; when the extended finger crosses the barrel line, the curl
    // plane is tilted about the finger direction so the digit wraps around the barrel instead.
    let failure: GripError | null = null;
    let done = false;
    for (const tiltDeg of GRIP.CURL_TILTS_DEG) {
      const c = c0.clone().applyAxisAngle(dir, THREE.MathUtils.degToRad(tiltDeg));
      const chain = makeChain(b, c, GRIP.SEGMENT_WEIGHTS);
      const fail = (e: GripError): void => {
        setCurl(chain, 0);
        failure ??= e;
      };
      if (solveCurl(chain, center, axis) === null) {
        fail(new GripError(`noContact:${name}`));
        continue;
      }
      const gap = distanceToAxis(wp(chain.tip), center, axis);
      if (!(gap >= bandLo - 1e-4 && gap <= bandHi)) {
        fail(new GripError(`gapOutOfBand:${name}`));
        continue;
      }
      const bad = [1, 2].find((i) => distanceToAxis(wp(b[i] as THREE.Object3D), center, axis) < minJoint);
      if (bad !== undefined) {
        fail(new GripError(`jointPenetration:${name}${bad + 1}`));
        continue;
      }
      tipGaps[name] = gap;
      done = true;
      break;
    }
    if (!done) throw failure ?? new GripError(`noContact:${name}`);
  }

  {
    const t = bones.thumb;
    const t1 = t[0] as THREE.Object3D;
    const t2 = t[1] as THREE.Object3D;
    const p2 = wp(t2);
    const closest = center.clone().addScaledVector(axis, p2.clone().sub(center).dot(axis));
    // Aim at the far (+n) flank of the barrel so the thumb wraps over it, opposite the palm.
    const toAxis = need(closest.addScaledVector(n, GRIP.THUMB_AIM_BIAS * GRIP.BARREL_RADIUS).sub(p2), "thumbToAxis");
    const c = need(need(p2.clone().sub(wp(t1)), "thumbDir").cross(toAxis), "thumbCurl");
    const chain = makeChain(t, c, GRIP.THUMB_SEGMENT_WEIGHTS);
    if (solveCurl(chain, center, axis) === null) throw new GripError("noContact:Thumb");
    const tipW = wp(chain.tip);
    tipGaps.Thumb = distanceToAxis(tipW, center, axis);
    if (tipW.sub(center).dot(n) < 0) throw new GripError("thumbOnPalmSide");
  }

  for (const [name, gap] of Object.entries(tipGaps)) {
    if (!(gap >= bandLo - 1e-4 && gap <= bandHi)) throw new GripError(`gapOutOfBand:${name}`);
  }

  // Joint clearance: no intermediate finger joint may sit inside the barrel.
  for (const name of FINGER_NAMES) {
    for (const i of [1, 2]) {
      const j = bones.fingers[name][i] as THREE.Object3D;
      if (distanceToAxis(wp(j), center, axis) < minJoint) throw new GripError(`jointPenetration:${name}${i + 1}`);
    }
  }
  return { center: center.clone(), lensDistance, tipGaps };
}

export function applyRightHandFlashlightGrip(
  mount: THREE.Object3D,
  bones: RightHandBones,
  flashGroup: THREE.Object3D
): GripResult {
  const tipGaps: Record<string, number> = {};
  const missing = missingBoneName(bones);
  if (missing) return { ok: false, reason: `missing:${missing}`, tipGaps };

  const hand = bones.hand as THREE.Object3D;
  const foreArm = bones.foreArm as THREE.Object3D;

  // 1. Snapshot every touched bone.
  const touched: THREE.Object3D[] = [hand];
  for (const n of FINGER_NAMES) for (let i = 0; i < 3; i++) touched.push(bones.fingers[n][i] as THREE.Object3D);
  for (let i = 0; i < 3; i++) touched.push(bones.thumb[i] as THREE.Object3D);
  const snapshot = touched.map((b) => b.quaternion.clone());
  const restore = (): void => {
    touched.forEach((b, i) => b.quaternion.copy(snapshot[i] as THREE.Quaternion));
    hand.updateWorldMatrix(true, true);
  };

  try {
    hand.updateWorldMatrix(true, true);
    const W = wp(hand);
    const F = need(W.clone().sub(wp(foreArm)), "forearm");
    const i1w = (): THREE.Vector3 => wp(bones.fingers.Index[0] as THREE.Object3D);
    const p1w = (): THREE.Vector3 => wp(bones.fingers.Pinky[0] as THREE.Object3D);
    const palmNormal = (): THREE.Vector3 =>
      need(i1w().sub(W).cross(p1w().sub(W)), "palmNormal");

    // 2. Palm roll about the forearm axis.
    const n0 = palmNormal();
    const alpha = THREE.MathUtils.degToRad(GRIP.PALM_INWARD_DEG);
    const target = new THREE.Vector3(0, -Math.cos(alpha), 0).add(new THREE.Vector3(-Math.sin(alpha), 0, 0));
    const n1 = need(target.addScaledVector(F, -target.dot(F)), "rollTarget");
    const a = need(n0.clone().addScaledVector(F, -n0.dot(F)), "rollFrom");
    const angle = Math.atan2(F.dot(a.clone().cross(n1)), a.dot(n1));
    const maxRoll = THREE.MathUtils.degToRad(GRIP.MAX_ROLL_DEG);
    rotateAboutWorldAxis(hand, F, THREE.MathUtils.clamp(angle, -maxRoll, maxRoll));
    hand.updateWorldMatrix(true, true);

    // 3. Grip frame.
    const n = palmNormal();
    const I1 = i1w();
    const P1 = p1w();
    const k = need(I1.clone().sub(P1), "knuckleLine");
    let axis = need(k.add(F.clone().multiplyScalar(GRIP.AXIS_FORWARD_WEIGHT)), "axis");
    axis = need(axis.addScaledVector(n, -axis.dot(n)), "axisOrtho");
    const forward = new THREE.Vector3(0, 0, -1);
    if (axis.dot(forward) < 0) axis.negate();
    if (axis.dot(forward) < MIN_FORWARD_DOT) axis = F.clone();
    if (axis.dot(forward) < MIN_FORWARD_DOT) throw new GripError("axisNotForward");

    const R = GRIP.BARREL_RADIUS;
    const center0 = W.clone()
      .lerp(I1.clone().add(P1).multiplyScalar(0.5), 0.78)
      .addScaledVector(n, R + GRIP.PALM_PAD)
      .addScaledVector(axis, GRIP.LENS_SHIFT);

    const solved = wrapDigits(bones, center0, axis, n);
    const { center, lensDistance, tipGaps: gaps } = solved;
    Object.assign(tipGaps, gaps);

    // 6. Attach the flashlight (position in mount space, then re-parent preserving world transform).
    flashGroup.position.copy(center);
    flashGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    mount.add(flashGroup);
    mount.updateMatrixWorld(true);
    hand.attach(flashGroup);

    return {
      ok: true,
      tipGaps,
      axis: axis.clone(),
      center: center.clone(),
      lensDistance,
      thumbOppositePalm: true,
    };
  } catch (err) {
    // 7. Fallback: restore every touched bone.
    restore();
    const reason = err instanceof GripError ? err.message : `error:${String(err)}`;
    return { ok: false, reason, tipGaps: {} };
  }
}
