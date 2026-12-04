import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isClear, WALK_OBSTACLES } from './collision';
import { EYE_HEIGHT, MAX_DT, MAX_SPEED, MAX_STEP, PITCH_LIMIT, PLAYER_RADIUS, ROOM_BOUNDS, TURN_RATE } from './walk-constants';
import {
  MOTION,
  applyCollisionFeedback,
  createPlayerMotion,
  damp,
  stepPlayerMotion,
  stepPose,
  targetSpeedFor,
  type PlayerMotionFrame,
  type PlayerMotionInput,
  type PlayerMotionState,
  type PlayerPose,
  type WalkIntent,
} from './player-motion';

/**
 * Ported from the `dead-hour` branch (`src/scene/playerMotion.test.ts`, 15 cases).
 * Speeds and the standing eye height are the walk values (task 1.2): the walk speed
 * is MAX_SPEED, and the other speeds keep dead-hour's ratios to walk.
 */

function input(over: Partial<PlayerMotionInput> = {}): PlayerMotionInput {
  return {
    dt: 1 / 60,
    yaw: 0,
    moveForward: 0,
    moveRight: 0,
    sprinting: false,
    crouching: false,
    chase: false,
    exhausted: false,
    lookYawRate: 0,
    lookPitchRate: 0,
    ...over,
  };
}

interface RunResult {
  state: PlayerMotionState;
  frames: PlayerMotionFrame[];
  x: number;
  z: number;
}

function run(
  start: PlayerMotionState,
  seconds: number,
  hz: number,
  over: Partial<PlayerMotionInput>,
): RunResult {
  let state = start;
  const frames: PlayerMotionFrame[] = [];
  let x = 0;
  let z = 0;
  const n = Math.round(seconds * hz);
  for (let k = 0; k < n; k++) {
    const f = stepPlayerMotion(state, input({ ...over, dt: 1 / hz }));
    state = f.state;
    x += f.dx;
    z += f.dz;
    frames.push(f);
  }
  return { state, frames, x, z };
}

const FWD = { moveForward: 1 } as const;

describe('playerMotion', () => {
  it('damp approaches target exponentially', () => {
    expect(damp(0, 1, 5, 0)).toBe(0);
    expect(damp(0, 1, 5, 1)).toBeCloseTo(1 - Math.exp(-5), 10);
  });

  it('reaches table speeds in steady state', () => {
    const modes: Array<[Partial<PlayerMotionInput>, number]> = [
      [{ crouching: true }, 1.36],
      [{}, 2.2],
      [{ sprinting: true }, 3.52],
      [{ chase: true }, 2.6],
      [{ chase: true, sprinting: true }, 5.2],
    ];
    for (const [over, expected] of modes) {
      const r = run(createPlayerMotion(), 2, 60, { ...FWD, ...over });
      const last = r.frames[r.frames.length - 1];
      expect(Math.abs(last.speed - expected)).toBeLessThan(0.01);
      expect(targetSpeedFor({ chase: false, sprinting: false, crouching: false, ...over })).toBe(expected);
    }
    expect(MOTION.speed.walk).toBe(MAX_SPEED);
  });

  it('accelerates with expected t90 and small chase deficit', () => {
    const t90 = (over: Partial<PlayerMotionInput>, target: number): number => {
      let s = createPlayerMotion();
      for (let k = 1; k <= 600; k++) {
        const f = stepPlayerMotion(s, input({ ...FWD, ...over, dt: 0.001 }));
        s = f.state;
        if (f.speed >= 0.9 * target) return k * 0.001;
      }
      return Infinity;
    };
    // dt clamp does not affect 1 ms steps
    const te = t90({}, MAX_SPEED);
    expect(te).toBeGreaterThanOrEqual(0.2);
    expect(te).toBeLessThanOrEqual(0.28);
    expect(t90({ chase: true }, 2.6)).toBeLessThanOrEqual(0.18);
    const r = run(createPlayerMotion(), 3, 60, { ...FWD, chase: true, sprinting: true });
    const ideal = 5.2 * 3;
    expect(Math.hypot(r.x, r.z)).toBeGreaterThan(ideal - 0.6);
  });

  it('decelerates to exactly zero in time', () => {
    const cases: Array<[Partial<PlayerMotionInput>, number]> = [
      [{}, 0.32],
      [{ sprinting: true }, 0.32],
      [{ chase: true, sprinting: true }, 0.36],
    ];
    for (const [over, limit] of cases) {
      const warm = run(createPlayerMotion(), 2, 60, { ...FWD, ...over });
      const stop = run(warm.state, limit, 600, { ...over });
      expect(stop.frames[stop.frames.length - 1].speed).toBeLessThan(0.05);
      const more = run(stop.state, 1, 60, { ...over, moveForward: 0, chase: false });
      expect(more.frames[more.frames.length - 1].speed).toBe(0);
      expect(more.state.vx).toBe(0);
      expect(more.state.vz).toBe(0);
    }
  });

  it('is frame-rate independent for constant input', () => {
    const results = [30, 60, 144].map((hz) => run(createPlayerMotion(), 1, hz, { ...FWD, moveRight: 1, yaw: 0.4 }));
    for (const r of results) {
      expect(Math.abs(r.state.vx - results[0].state.vx)).toBeLessThan(0.01);
      expect(Math.abs(r.state.vz - results[0].state.vz)).toBeLessThan(0.01);
      expect(Math.abs(r.x - results[0].x)).toBeLessThan(0.03);
      expect(Math.abs(r.z - results[0].z)).toBeLessThan(0.03);
    }
  });

  it('moves forward along -Z at yaw 0 and right along +X', () => {
    const f = run(createPlayerMotion(), 1, 60, FWD);
    expect(f.z).toBeLessThan(-1);
    const r = run(createPlayerMotion(), 1, 60, { moveRight: 1 });
    expect(r.x).toBeGreaterThan(1);
  });

  it('collision feedback zeroes only the blocked axis', () => {
    const s = { ...createPlayerMotion(), vx: 2, vz: -3 };
    expect(applyCollisionFeedback(s, true, false)).toEqual({ ...s, vx: 0 });
    expect(applyCollisionFeedback(s, false, true)).toEqual({ ...s, vz: 0 });
    expect(applyCollisionFeedback(s, false, false)).toEqual(s);
    expect(s.vx).toBe(2);
  });

  it('emits about 10 footsteps over 11.1 m and none when slow', () => {
    let state = createPlayerMotion();
    let dist = 0;
    let steps = 0;
    let guard = 0;
    while (dist < 11.1 && guard++ < 5000) {
      const f = stepPlayerMotion(state, input(FWD));
      state = f.state;
      dist += Math.hypot(f.dx, f.dz);
      if (f.footstep) steps++;
    }
    expect(Math.abs(steps - 10)).toBeLessThanOrEqual(1);

    let s = createPlayerMotion();
    for (let k = 0; k < 300; k++) {
      const f = stepPlayerMotion(s, input());
      s = f.state;
      expect(f.footstep).toBe(false);
    }
  });

  it('keeps bobY continuous at 60 Hz across start, stop and sprint toggles', () => {
    let s = createPlayerMotion();
    let prev = 0;
    let first = true;
    const phases: Array<[number, Partial<PlayerMotionInput>]> = [
      [60, FWD],
      [60, { ...FWD, sprinting: true }],
      [30, FWD],
      [60, { ...FWD, sprinting: true, chase: true }],
      [60, { ...FWD, chase: true }],
      [60, {}],
      [60, { ...FWD, exhausted: true }],
    ];
    for (const [n, over] of phases) {
      for (let k = 0; k < n; k++) {
        const f = stepPlayerMotion(s, input(over));
        s = f.state;
        if (!first) expect(Math.abs(f.bobY - prev)).toBeLessThanOrEqual(0.012);
        prev = f.bobY;
        first = false;
      }
    }
  });

  it('stays within bounds for random input sequences', () => {
    const frameArb = fc.record({
      dt: fc.double({ min: 0, max: 0.2, noNaN: true }),
      yaw: fc.double({ min: -7, max: 7, noNaN: true }),
      moveForward: fc.integer({ min: -1, max: 1 }),
      moveRight: fc.integer({ min: -1, max: 1 }),
      sprinting: fc.boolean(),
      crouching: fc.boolean(),
      chase: fc.boolean(),
      exhausted: fc.boolean(),
      lookYawRate: fc.double({ min: -30, max: 30, noNaN: true }),
      lookPitchRate: fc.double({ min: -30, max: 30, noNaN: true }),
      reducedMotion: fc.boolean(),
    });
    fc.assert(
      fc.property(fc.array(frameArb, { minLength: 120, maxLength: 120 }), (seq) => {
        let s = createPlayerMotion();
        for (const i of seq) {
          const f = stepPlayerMotion(s, i);
          s = f.state;
          if (Math.abs(f.bobY) > 0.05) return false;
          if (Math.abs(f.bobX) > 0.03) return false;
          if (Math.abs(f.roll) > 0.035) return false;
          if (Math.abs(f.arm.x) > 0.025 + 1e-9) return false;
          if (Math.abs(f.arm.y) > 0.04 + 1e-9) return false;
          if (Math.abs(f.arm.rotX) > 0.04 + 1e-9) return false;
          if (Math.abs(f.arm.rotY) > 0.06 + 1e-9) return false;
          if (Math.abs(f.arm.rotZ) > 0.03 + 1e-9) return false;
          if (f.eyeHeight < 0.92 - 1e-9 || f.eyeHeight > EYE_HEIGHT + 1e-9) return false;
          if (![f.dx, f.dz, f.bobX, f.bobY, f.pitchOffset].every(Number.isFinite)) return false;
        }
        return true;
      }),
      { numRuns: 300 },
    );
  });

  it('breathes at 0.23 Hz (rest) and 0.55 Hz (exhausted) with 0.0045 m amplitude', () => {
    const measure = (exhausted: boolean, seconds: number) => {
      const r = run(createPlayerMotion(), seconds, 120, { exhausted });
      const ys = r.frames.map((f) => f.bobY);
      let crossings = 0;
      for (let k = 1; k < ys.length; k++) if (ys[k - 1] < 0 && ys[k] >= 0) crossings++;
      return { ys, crossings };
    };
    const rest = measure(false, 30);
    const amp = Math.max(...rest.ys);
    expect(Math.abs(amp - 0.0045)).toBeLessThanOrEqual(0.0005);
    expect(Math.abs(rest.crossings / 30 - 0.23)).toBeLessThan(0.05);
    const tired = measure(true, 20);
    expect(Math.abs(tired.crossings / 20 - 0.55)).toBeLessThan(0.08);
  });

  it('changes eye height 90% within 0.25 s when crouching', () => {
    const r = run(createPlayerMotion(), 0.25, 60, { crouching: true });
    const h = r.frames[r.frames.length - 1].eyeHeight;
    const span = EYE_HEIGHT - 0.92;
    const done = (EYE_HEIGHT - h) / span;
    expect(done).toBeGreaterThanOrEqual(0.9);
    const up = run({ ...createPlayerMotion(), height: 0.92 }, 0.25, 60, {});
    expect((up.frames[up.frames.length - 1].eyeHeight - 0.92) / span).toBeGreaterThanOrEqual(0.9);
  });

  it('scales bob by 0.35 and zeroes roll under reduced motion', () => {
    const over = { ...FWD, moveRight: 1 };
    const normal = run(createPlayerMotion(), 3, 60, over);
    const reduced = run(createPlayerMotion(), 3, 60, { ...over, reducedMotion: true });
    expect(Math.max(...reduced.frames.map((f) => Math.abs(f.roll)))).toBe(0);
    expect(Math.max(...normal.frames.map((f) => Math.abs(f.roll)))).toBeGreaterThan(0.005);
    const bx = (r: RunResult) => Math.max(...r.frames.slice(60).map((f) => Math.abs(f.bobX)));
    expect(bx(reduced) / bx(normal)).toBeCloseTo(0.35, 2);
  });

  it('is deterministic and does not mutate input state', () => {
    const seq: PlayerMotionInput[] = [];
    for (let k = 0; k < 200; k++) {
      seq.push(
        input({
          yaw: k * 0.03,
          moveForward: k % 40 < 25 ? 1 : 0,
          moveRight: k % 70 < 20 ? 1 : 0,
          sprinting: k % 90 < 30,
          lookYawRate: Math.sin(k) * 5,
        }),
      );
    }
    const play = () => {
      let s = createPlayerMotion();
      return seq.map((i) => {
        const f = stepPlayerMotion(s, i);
        s = f.state;
        return f;
      });
    };
    expect(play()).toEqual(play());

    const s0 = { ...createPlayerMotion(), vx: 1, vz: 1 };
    const snap = JSON.stringify(s0);
    const frozen = Object.freeze({ ...s0 });
    const f = stepPlayerMotion(frozen, input(FWD));
    expect(JSON.stringify(s0)).toBe(snap);
    expect(f.state).not.toBe(frozen);
  });

  it('source has no Math.random, Date, performance, React or three', () => {
    const src = readFileSync(new URL('./player-motion.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/Math\.random/);
    expect(src).not.toMatch(/\bDate\b/);
    expect(src).not.toMatch(/\bperformance\b/);
    expect(src).not.toMatch(/from\s+['"](react|three)[^'"]*['"]/);
    expect(MOTION.speed.walk).toBe(MAX_SPEED);
  });
});

describe('stepPose (walk, collision applied)', () => {
  const pose0 = (over: Partial<PlayerPose> = {}): PlayerPose => ({
    x: 0,
    z: 2,
    yaw: 0,
    pitch: 0,
    motion: createPlayerMotion(),
    ...over,
  });
  const world = { obstacles: WALK_OBSTACLES, bounds: ROOM_BOUNDS };
  const none = { yaw: 0, pitch: 0 };
  const idle: WalkIntent = { forward: 0, strafe: 0, turn: 0 };

  it('turns at TURN_RATE with the turn intent (positive is left)', () => {
    let p = pose0();
    for (let k = 0; k < 60; k++) p = stepPose(p, { ...idle, turn: 1 }, none, 1 / 60, world);
    expect(p.yaw).toBeCloseTo(TURN_RATE, 6);
    let q = pose0();
    for (let k = 0; k < 60; k++) q = stepPose(q, { ...idle, turn: -1 }, none, 1 / 60, world);
    expect(q.yaw).toBeCloseTo(-TURN_RATE, 6);
  });

  it('clamps the pitch from look deltas to PITCH_LIMIT', () => {
    expect(stepPose(pose0(), idle, { yaw: 0, pitch: 5 }, 1 / 60, world).pitch).toBe(PITCH_LIMIT);
    expect(stepPose(pose0(), idle, { yaw: 0, pitch: -5 }, 1 / 60, world).pitch).toBe(-PITCH_LIMIT);
  });

  it('a diagonal is no faster than a straight move', () => {
    const run2 = (intent: WalkIntent) => {
      let p = pose0({ x: 0, z: 0 });
      for (let k = 0; k < 120; k++) p = stepPose(p, intent, none, 1 / 60, { obstacles: [], bounds: ROOM_BOUNDS });
      return Math.hypot(p.x, p.z);
    };
    const straight = run2({ forward: 1, strafe: 0, turn: 0 });
    const diagonal = run2({ forward: 1, strafe: 1, turn: 0 });
    expect(Math.abs(diagonal - straight)).toBeLessThan(0.01);
  });

  it('a long pause moves no more than one clamped step', () => {
    const p = stepPose(pose0({ x: 0, z: 0 }), { forward: 1, strafe: 0, turn: 0 }, none, 10, { obstacles: [], bounds: ROOM_BOUNDS });
    expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(MAX_SPEED * MAX_DT + 1e-9);
    expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(MAX_STEP);
  });

  it('walking into the belt stops at its face and never inside a hit box', () => {
    let p = pose0({ x: -1, z: 2 });
    for (let k = 0; k < 300; k++) p = stepPose(p, { forward: 1, strafe: 0, turn: 0 }, none, 1 / 60, world);
    expect(p.z).toBeGreaterThan(0.93);
    expect(p.z).toBeLessThan(1.0);
    expect(isClear({ x: p.x, z: p.z }, PLAYER_RADIUS, WALK_OBSTACLES, ROOM_BOUNDS)).toBe(true);
  });
});
