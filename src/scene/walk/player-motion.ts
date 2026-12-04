/**
 * Pure first-person locomotion model (frame-rate independent, deterministic).
 * Ported from the `dead-hour` branch (`src/scene/playerMotion.ts`). No React, no three,
 * no clock, no randomness. Never mutates its input state.
 */
import { resolveMove, type Box } from './collision';
import {
  EYE_HEIGHT,
  MAX_DT,
  MAX_SPEED,
  PITCH_LIMIT,
  PLAYER_RADIUS,
  TURN_RATE,
  type Bounds,
} from './walk-constants';

export const MOTION = {
  speed: { crouch: 1.36, walk: MAX_SPEED, sprint: 3.52, chaseWalk: 2.6, chaseSprint: 5.2 },
  kAccel: 9.5,
  kDecel: 15,
  kChase: 14,
  bobAmp: { crouch: 0.012, walk: 0.028, sprint: 0.038, chaseWalk: 0.032, chaseSprint: 0.042 },
  stepBase: 0.75,
  stepPerSpeed: 0.12,
  stepSpeedMin: 0.3,
  walkRef: 3.0,
  chaseWalkRef: 3.55,
  stopSpeed: 0.02,
  breathY: 0.0045,
  breathPitch: 0.0025,
  breathHz: 0.23,
  breathHzExhausted: 0.55,
  breathExhaustedMul: 2.2,
  rollMax: 0.026,
  rollRate: 7,
  rollSpeedRef: 4.8,
  eyeStand: EYE_HEIGHT,
  eyeCrouch: 0.92,
  heightRate: 10,
  armRate: 9,
  reducedBobScale: 0.35,
  dtMax: MAX_DT,
  lookRateMax: 12,
} as const;

export interface PlayerMotionState {
  vx: number;
  vz: number;
  bobPhase: number;
  bobWeight: number;
  bobAmp: number;
  breathPhase: number;
  height: number;
  roll: number;
  armX: number;
  armY: number;
  armRotX: number;
  armRotY: number;
  armRotZ: number;
}

export interface PlayerMotionInput {
  dt: number;
  yaw: number;
  moveForward: number;
  moveRight: number;
  sprinting: boolean;
  crouching: boolean;
  chase: boolean;
  exhausted: boolean;
  lookYawRate: number;
  lookPitchRate: number;
  reducedMotion?: boolean;
}

export interface PlayerMotionFrame {
  state: PlayerMotionState;
  dx: number;
  dz: number;
  bobX: number;
  bobY: number;
  pitchOffset: number;
  roll: number;
  eyeHeight: number;
  arm: { x: number; y: number; rotX: number; rotY: number; rotZ: number };
  footstep: boolean;
  speed: number;
}

const TWO_PI = Math.PI * 2;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function finite(v: number): number {
  return Number.isFinite(v) ? v : 0;
}

/** Exponential approach, frame-rate independent. */
export function damp(current: number, target: number, rate: number, dt: number): number {
  return target + (current - target) * Math.exp(-rate * dt);
}

export function targetSpeedFor(i: Pick<PlayerMotionInput, 'chase' | 'sprinting' | 'crouching'>): number {
  if (i.chase) return i.sprinting ? MOTION.speed.chaseSprint : MOTION.speed.chaseWalk;
  if (i.crouching) return MOTION.speed.crouch;
  return i.sprinting ? MOTION.speed.sprint : MOTION.speed.walk;
}

function bobAmplitudeFor(i: Pick<PlayerMotionInput, 'chase' | 'sprinting' | 'crouching'>): number {
  if (i.chase) return i.sprinting ? MOTION.bobAmp.chaseSprint : MOTION.bobAmp.chaseWalk;
  if (i.crouching) return MOTION.bobAmp.crouch;
  return i.sprinting ? MOTION.bobAmp.sprint : MOTION.bobAmp.walk;
}

export function createPlayerMotion(eyeHeight: number = MOTION.eyeStand): PlayerMotionState {
  return {
    vx: 0,
    vz: 0,
    bobPhase: 0,
    bobWeight: 0,
    bobAmp: 0,
    breathPhase: 0,
    height: eyeHeight,
    roll: 0,
    armX: 0,
    armY: 0,
    armRotX: 0,
    armRotY: 0,
    armRotZ: 0,
  };
}

export function stepPlayerMotion(s: PlayerMotionState, i: PlayerMotionInput): PlayerMotionFrame {
  const dt = clamp(finite(i.dt), 0, MOTION.dtMax);
  const yaw = finite(i.yaw);
  const mf = clamp(finite(i.moveForward), -1, 1);
  const mr = clamp(finite(i.moveRight), -1, 1);
  const reduced = i.reducedMotion === true;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);

  // 1. Wish vector (forward = (-sin, -cos), right = (cos, -sin)).
  let wx = -sin * mf + cos * mr;
  let wz = -cos * mf - sin * mr;
  const wl = Math.hypot(wx, wz);
  const hasWish = wl > 0;
  if (hasWish) {
    wx /= wl;
    wz /= wl;
  }

  // 2. Target velocity and rate.
  const top = targetSpeedFor(i);
  const tx = wx * top;
  const tz = wz * top;
  const k = i.chase ? MOTION.kChase : hasWish ? MOTION.kAccel : MOTION.kDecel;

  // 3. Exact exponential integration.
  const a = 1 - Math.exp(-k * dt);
  const ex = s.vx - tx;
  const ez = s.vz - tz;
  const dx = tx * dt + (ex * a) / k;
  const dz = tz * dt + (ez * a) / k;
  let vx = tx + ex * (1 - a);
  let vz = tz + ez * (1 - a);
  if (!hasWish && Math.hypot(vx, vz) < MOTION.stopSpeed) {
    vx = 0;
    vz = 0;
  }

  // 4. Speed and lateral velocity.
  const speed = Math.hypot(vx, vz);
  const vRight = vx * cos - vz * sin;

  // 5. Head bob.
  const stepLen = MOTION.stepBase + MOTION.stepPerSpeed * speed;
  const phase = s.bobPhase;
  const phase2 = phase + (Math.PI * speed * dt) / stepLen;
  const footstep =
    speed > MOTION.stepSpeedMin &&
    Math.floor((phase2 - Math.PI / 2) / Math.PI) > Math.floor((phase - Math.PI / 2) / Math.PI);
  const walkRef = i.chase ? MOTION.chaseWalkRef : MOTION.walkRef;
  const bobWeight = damp(s.bobWeight, Math.min(1, speed / walkRef), 8, dt);
  const bobAmp = damp(s.bobAmp, speed > MOTION.stepSpeedMin ? bobAmplitudeFor(i) : 0, 6, dt);
  const scale = reduced ? MOTION.reducedBobScale : 1;
  const sp = Math.sin(phase2);
  let bobY = -bobAmp * bobWeight * sp * sp * scale;
  const bobX = 0.5 * bobAmp * bobWeight * sp * scale;

  // 6. Breathing.
  const f = i.exhausted ? MOTION.breathHzExhausted : MOTION.breathHz;
  const m = i.exhausted ? MOTION.breathExhaustedMul : 1;
  const breathPhase = (s.breathPhase + TWO_PI * f * dt) % (TWO_PI * 1000);
  const bw = 1 - bobWeight;
  bobY += MOTION.breathY * m * bw * Math.sin(breathPhase);
  const pitchOffset = MOTION.breathPitch * m * bw * Math.sin(breathPhase - 0.6);

  // 7. Roll.
  const rollTarget = reduced ? 0 : -clamp(vRight / MOTION.rollSpeedRef, -1, 1) * MOTION.rollMax;
  const roll = damp(s.roll, rollTarget, MOTION.rollRate, dt);

  // 8. Height.
  const height = damp(s.height, i.crouching ? MOTION.eyeCrouch : MOTION.eyeStand, MOTION.heightRate, dt);

  // 9. Arms.
  const yawRate = clamp(finite(i.lookYawRate), -MOTION.lookRateMax, MOTION.lookRateMax);
  const pitchRate = clamp(finite(i.lookPitchRate), -MOTION.lookRateMax, MOTION.lookRateMax);
  const ar = MOTION.armRate;
  const armX = damp(s.armX, clamp(-vRight * 0.0045, -0.025, 0.025), ar, dt);
  const armY = damp(s.armY, clamp(0.55 * bobY, -0.04, 0.04), ar, dt);
  const armRotY = damp(s.armRotY, clamp(-yawRate * 0.012, -0.06, 0.06), ar, dt);
  const armRotX = damp(s.armRotX, clamp(-pitchRate * 0.01, -0.04, 0.04), ar, dt);
  const armRotZ = damp(s.armRotZ, clamp(-vRight * 0.006, -0.03, 0.03), ar, dt);

  const state: PlayerMotionState = {
    vx,
    vz,
    bobPhase: phase2,
    bobWeight,
    bobAmp,
    breathPhase,
    height,
    roll,
    armX,
    armY,
    armRotX,
    armRotY,
    armRotZ,
  };

  return {
    state,
    dx,
    dz,
    bobX,
    bobY,
    pitchOffset,
    roll,
    eyeHeight: height,
    arm: { x: armX, y: armY, rotX: armRotX, rotY: armRotY, rotZ: armRotZ },
    footstep,
    speed,
  };
}

export function applyCollisionFeedback(
  s: PlayerMotionState,
  blockedX: boolean,
  blockedZ: boolean,
): PlayerMotionState {
  return { ...s, vx: blockedX ? 0 : s.vx, vz: blockedZ ? 0 : s.vz };
}

/** The walker: position on the floor, yaw and pitch, and the kinematic state. */
export interface PlayerPose {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  motion: PlayerMotionState;
}

/** Held movement keys, each -1, 0 or 1 (`keys.ts`). Turn is positive to the left. */
export interface WalkIntent {
  forward: number;
  strafe: number;
  turn: number;
}

/** Mouse or drag look since the last step, in radians. */
export interface LookDelta {
  yaw: number;
  pitch: number;
}

export interface WalkWorld {
  obstacles: readonly Box[];
  bounds: Bounds;
}

/**
 * One walk step. Only the position, the yaw and the pitch are used by the camera. The
 * bob, roll and arm values are computed by the port and dropped (requirement 2.8).
 */
export function stepPose(
  p: PlayerPose,
  intent: WalkIntent,
  look: LookDelta,
  dt: number,
  world: WalkWorld,
): PlayerPose {
  const step = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), MOTION.dtMax) : 0;
  const turn = Math.min(Math.max(intent.turn, -1), 1);
  const yaw = p.yaw + TURN_RATE * turn * step + (Number.isFinite(look.yaw) ? look.yaw : 0);
  const pitchIn = p.pitch + (Number.isFinite(look.pitch) ? look.pitch : 0);
  const pitch = Math.min(Math.max(pitchIn, -PITCH_LIMIT), PITCH_LIMIT);
  const frame = stepPlayerMotion(p.motion, {
    dt: step,
    yaw,
    moveForward: intent.forward,
    moveRight: intent.strafe,
    sprinting: false,
    crouching: false,
    chase: false,
    exhausted: false,
    lookYawRate: 0,
    lookPitchRate: 0,
    reducedMotion: true,
  });
  const to = { x: p.x + frame.dx, z: p.z + frame.dz };
  const at = resolveMove(p, to, PLAYER_RADIUS, world.obstacles, world.bounds);
  return {
    x: at.x,
    z: at.z,
    yaw,
    pitch,
    motion: applyCollisionFeedback(frame.state, at.x !== to.x, at.z !== to.z),
  };
}
