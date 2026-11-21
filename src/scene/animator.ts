import {
  advanceBelt,
  cameraPose,
  sampleFrame,
  type CameraMove,
  type FrameSample,
} from './animation';
import { CAMERA_MOVE_MS } from './constants';
import type { CameraPose } from './look';
import type { CameraPreset, VisualParams } from './mapping';
import {
  CHANNEL_RAMP_MS,
  busy as channelBusy,
  displayLevel,
  initChannel,
  stepChannel,
  updateChannel,
  wakeAt as channelWakeAt,
  type ChannelState,
} from './transitions';

/** Pure state and functions used by the frame callback. No clock, React, DOM or renderer. */

export interface AnimatorState {
  channels: {
    lights: ChannelState;
    beacon: ChannelState;
    glow: ChannelState;
  } | null;
  beltPhase: number;
  lastNow: number | null;
  preset: CameraPreset | null;
  driftM: number;
  move: CameraMove | null;
}

export interface AnimatorFrame {
  sample: FrameSample;
  levels: { lights: number; beacon: number; glow: number };
  camera: CameraPose;
  /** Frames are needed while a ramp or a camera move runs. */
  busy: boolean;
  /** Time at which a held transition opens, or null. */
  wakeAt: number | null;
}

export function createAnimator(): AnimatorState {
  return {
    channels: null,
    beltPhase: 0,
    lastNow: null,
    preset: null,
    driftM: 0,
    move: null,
  };
}

/** Feeds the governor channels and starts a camera move on an in-place preset change. */
export function onModel(
  state: AnimatorState,
  params: VisualParams,
  cursor: number,
  now: number,
): AnimatorState {
  const lights = params.lightsOn ? 1 : 0;
  const beacon = params.beaconLit ? 1 : 0;
  const rm = params.reducedMotion;
  if (state.channels === null || state.preset === null) {
    return {
      ...state,
      channels: {
        lights: initChannel(lights, cursor, CHANNEL_RAMP_MS.lights),
        beacon: initChannel(beacon, cursor, CHANNEL_RAMP_MS.beacon),
        glow: initChannel(params.glow, cursor, CHANNEL_RAMP_MS.glow),
      },
      preset: params.camera,
      driftM: params.driftM,
      move: null,
    };
  }
  let move = state.move;
  if (params.camera !== state.preset) {
    move = rm
      ? null
      : {
          from: cameraPose(state.preset, now, state.driftM, state.move),
          startMs: now,
        };
  } else if (rm) {
    move = null;
  }
  return {
    ...state,
    channels: {
      lights: updateChannel(state.channels.lights, lights, cursor, now, rm),
      beacon: updateChannel(state.channels.beacon, beacon, cursor, now, rm),
      glow: updateChannel(state.channels.glow, params.glow, cursor, now, rm),
    },
    preset: params.camera,
    driftM: params.driftM,
    move,
  };
}

/** One frame: advances the governor, the belt phase and the camera move. */
export function stepAnimator(
  state: AnimatorState,
  params: VisualParams,
  now: number,
): { state: AnimatorState; frame: AnimatorFrame } {
  const base = state.channels === null ? onModel(state, params, 0, now) : state;
  const channels = base.channels as NonNullable<AnimatorState['channels']>;
  const stepped = {
    lights: stepChannel(channels.lights, now),
    beacon: stepChannel(channels.beacon, now),
    glow: stepChannel(channels.glow, now),
  };
  const dtS = base.lastNow === null ? 0 : (now - base.lastNow) / 1000;
  const beltPhase = advanceBelt(base.beltPhase, params.beltUvRate, dtS);
  const moveActive =
    base.move !== null && now < base.move.startMs + CAMERA_MOVE_MS;
  const camera = cameraPose(
    params.camera,
    now,
    params.driftM,
    moveActive ? base.move : null,
  );
  const wakes = [stepped.lights, stepped.beacon, stepped.glow]
    .map(channelWakeAt)
    .filter((w): w is number => w !== null);
  const next: AnimatorState = {
    ...base,
    channels: stepped,
    beltPhase,
    lastNow: now,
    preset: params.camera,
    driftM: params.driftM,
    move: moveActive ? base.move : null,
  };
  return {
    state: next,
    frame: {
      sample: sampleFrame(params, now, beltPhase),
      levels: {
        lights: displayLevel(stepped.lights, now),
        beacon: displayLevel(stepped.beacon, now),
        glow: displayLevel(stepped.glow, now),
      },
      camera,
      busy:
        moveActive ||
        channelBusy(stepped.lights) ||
        channelBusy(stepped.beacon) ||
        channelBusy(stepped.glow),
      wakeAt: wakes.length === 0 ? null : Math.min(...wakes),
    },
  };
}
