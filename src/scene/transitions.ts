import {
  BEACON_RAMP_MS,
  GATE_MS,
  GLOW_RAMP_MS,
  LIGHTS_RAMP_MS,
} from './constants';

/**
 * Transition governor (design: Transition governor). One channel per light-like output.
 * Pure: time is a parameter, every function returns a new state.
 */

export type ChannelName = 'lights' | 'beacon' | 'glow';

/** Full-scale ramp per channel in ms (0 under Reduced_Motion). */
export const CHANNEL_RAMP_MS: Record<ChannelName, number> = {
  lights: LIGHTS_RAMP_MS,
  beacon: BEACON_RAMP_MS,
  glow: GLOW_RAMP_MS,
};

export interface ChannelState {
  /** Level as of the last update or step. */
  value: number;
  /** Ramp origin and destination; equal when nothing ramps. */
  from: number;
  to: number;
  rampStart: number;
  rampLen: number;
  /** Full-scale ramp length of this channel. */
  rampMs: number;
  /** Latest requested target; differs from `to` while a reversal is held. */
  target: number;
  lastChangeAt: number;
  /** Direction of the last started change: -1, 0 or 1. */
  lastDir: -1 | 0 | 1;
  /** Largest Model cursor that contributed to `value`. */
  srcMax: number;
  /** Cursor of the latest update. */
  prevCursor: number;
  /** Time at which a held reversal may start; null when none is held. */
  pendingWakeAt: number | null;
  reduced: boolean;
}

export function initChannel(
  value: number,
  cursor: number,
  rampMs: number,
): ChannelState {
  return {
    value,
    from: value,
    to: value,
    rampStart: 0,
    rampLen: 0,
    rampMs,
    target: value,
    lastChangeAt: Number.NEGATIVE_INFINITY,
    lastDir: 0,
    srcMax: cursor,
    prevCursor: cursor,
    pendingWakeAt: null,
    reduced: false,
  };
}

const sign = (x: number): -1 | 0 | 1 => (x > 0 ? 1 : x < 0 ? -1 : 0);

/** Interpolated level at `now`, without changing the state. */
export function displayLevel(state: ChannelState, now: number): number {
  if (state.from === state.to || state.rampLen <= 0) return state.to;
  const u = Math.min(1, Math.max(0, (now - state.rampStart) / state.rampLen));
  return state.from + (state.to - state.from) * u;
}

/** True while a ramp is running (frames are needed). */
export function busy(state: ChannelState): boolean {
  return state.from !== state.to;
}

/** The time at which a held reversal opens, or null. */
export function wakeAt(state: ChannelState): number | null {
  return state.pendingWakeAt;
}

function cut(state: ChannelState, v: number): ChannelState {
  return {
    ...state,
    value: v,
    from: v,
    to: v,
    rampLen: 0,
    pendingWakeAt: null,
  };
}

/** Rule 4: start a ramp from the current value to `v` (a cut when the ramp length is 0). */
function startRamp(
  state: ChannelState,
  v: number,
  c: number,
  now: number,
): ChannelState {
  const len = state.reduced ? 0 : state.rampMs * Math.abs(v - state.value);
  return {
    ...state,
    value: len > 0 ? state.value : v,
    from: len > 0 ? state.value : v,
    to: v,
    rampStart: now,
    rampLen: len,
    target: v,
    pendingWakeAt: null,
    lastChangeAt: now,
    lastDir: sign(v - state.value),
    srcMax: Math.max(state.srcMax, c),
  };
}
/** Advances a running ramp to `now`. */
function advanceRamp(state: ChannelState, now: number): ChannelState {
  if (state.from === state.to) return state;
  const done = state.rampLen <= 0 || now >= state.rampStart + state.rampLen;
  return done
    ? { ...state, value: state.to, from: state.to, rampLen: 0 }
    : { ...state, value: displayLevel(state, now) };
}

/**
 * Starts a held reversal once its gate has opened. The ramp starts at the wake time itself,
 * not at the (possibly later) frame that notices it, so frame cadence does not change the result.
 */
function resolvePending(state: ChannelState, now: number): ChannelState {
  const wake = state.pendingWakeAt;
  if (wake === null || now < wake) return state;
  const s = { ...state, pendingWakeAt: null };
  return s.target !== s.value
    ? advanceRamp(startRamp(s, s.target, s.prevCursor, wake), now)
    : s;
}
/** Advances a running ramp and starts a held reversal once its gate has opened. */
export function stepChannel(state: ChannelState, now: number): ChannelState {
  return resolvePending(advanceRamp(state, now), now);
}
/**
 * Applies a Model update at time `now` with target `v` and cursor `c`.
 * Rules (design): same target; backward cut; reversal gate; ramp.
 */
export function updateChannel(
  prev: ChannelState,
  v: number,
  c: number,
  now: number,
  reducedMotion: boolean,
): ChannelState {
  const p = prev.prevCursor;
  let s = advanceRamp({ ...prev, reduced: reducedMotion }, now);
  const backward = c < p && s.srcMax > c;
  const ramping = s.from !== s.to;

  // Rule 1: same requested target.
  if (v === s.target) {
    if (backward && (ramping || s.pendingWakeAt !== null || s.value !== v)) {
      // Showing state from a later cursor: finish at the target now.
      s = cut(s, v);
      return { ...s, srcMax: c, prevCursor: c };
    }
    if (!ramping && s.pendingWakeAt === null) s = { ...s, srcMax: c };
    return resolvePending({ ...s, prevCursor: c }, now);
  }

  // Rule 2: backward move while showing a later cursor's state.
  if (backward) {
    const dir = sign(v - s.value);
    s = cut({ ...s, target: v }, v);
    return {
      ...s,
      lastChangeAt: dir === 0 ? s.lastChangeAt : now,
      lastDir: dir === 0 ? s.lastDir : dir,
      srcMax: c,
      prevCursor: c,
    };
  }

  // The new target is already displayed: nothing to ramp, nothing to gate.
  if (!ramping && v === s.value) {
    return {
      ...s,
      target: v,
      pendingWakeAt: null,
      srcMax: Math.max(s.srcMax, c),
      prevCursor: c,
    };
  }

  // Rule 3: an opposing change within the gate is held.
  const dir = sign(v - s.value);
  if (dir !== 0 && dir === -s.lastDir && now - s.lastChangeAt < GATE_MS) {
    // Freeze at the current value (it belongs to a cursor <= c).
    const frozen = { ...s, from: s.value, to: s.value, rampLen: 0, target: v };
    return {
      ...frozen,
      pendingWakeAt: s.lastChangeAt + GATE_MS,
      prevCursor: c,
    };
  }

  // Rule 4.
  return { ...startRamp(s, v, c, now), prevCursor: c };
}
