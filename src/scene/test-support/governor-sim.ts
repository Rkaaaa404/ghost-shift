import { flickerFactor, beaconLampLevel } from '../animation';
import { toVisualParams, type VisualParams } from '../mapping';
import type { SceneViewModel } from '../model';
import {
  CHANNEL_RAMP_MS,
  displayLevel,
  initChannel,
  stepChannel,
  updateChannel,
  type ChannelState,
} from '../transitions';
import type { ModelSequence } from './arbitraries';

/** Replays a Model sequence through the three governor channels. Test code only (P11). */

export interface Channels {
  lights: ChannelState;
  beacon: ChannelState;
  glow: ChannelState;
}

export const TICK_MS = 1000 / 60;

export interface SimHooks {
  /** After a Model update (the cursor is the update's cursor). */
  onUpdate?(now: number, model: SceneViewModel, channels: Channels): void;
  /** At every 60 Hz tick, after stepping. */
  onTick?(
    now: number,
    params: VisualParams,
    channels: Channels,
    levels: Levels,
  ): void;
}

export interface Levels {
  lights: number;
  beacon: number;
  glow: number;
  /** Overhead luminance: lights level times flicker. */
  overhead: number;
  /** Beacon lamp luminance: beacon level times lamp sweep. */
  lamp: number;
}

function targets(p: VisualParams): {
  lights: number;
  beacon: number;
  glow: number;
} {
  return {
    lights: p.lightsOn ? 1 : 0,
    beacon: p.beaconLit ? 1 : 0,
    glow: p.glow,
  };
}

function update(
  ch: Channels,
  p: VisualParams,
  cursor: number,
  now: number,
): Channels {
  const t = targets(p);
  const rm = p.reducedMotion;
  return {
    lights: updateChannel(ch.lights, t.lights, cursor, now, rm),
    beacon: updateChannel(ch.beacon, t.beacon, cursor, now, rm),
    glow: updateChannel(ch.glow, t.glow, cursor, now, rm),
  };
}

function step(ch: Channels, now: number): Channels {
  return {
    lights: stepChannel(ch.lights, now),
    beacon: stepChannel(ch.beacon, now),
    glow: stepChannel(ch.glow, now),
  };
}

export function levelsAt(ch: Channels, p: VisualParams, now: number): Levels {
  const lights = displayLevel(ch.lights, now);
  const beacon = displayLevel(ch.beacon, now);
  return {
    lights,
    beacon,
    glow: displayLevel(ch.glow, now),
    overhead: lights * flickerFactor(now, p.flickerDepth),
    lamp: beacon * (p.beaconSpin > 0 ? beaconLampLevel(now, 1) : 1),
  };
}

/** Absolute time of each step (the first step is the initial state at time 0). */
export function stepTimes(seq: ModelSequence): number[] {
  const out: number[] = [];
  let t = 0;
  seq.steps.forEach((s, i) => {
    t += i === 0 ? 0 : s.dtMs;
    out.push(t);
  });
  return out;
}

/** Applies the steps at their own times and ticks at 60 Hz for `tailMs` after the last one. */
export function simulate(
  seq: ModelSequence,
  tailMs: number,
  hooks: SimHooks = {},
): Channels {
  const first = seq.steps[0];
  if (first === undefined) throw new Error('empty sequence');
  const firstParams = toVisualParams(first.model);
  const t0 = targets(firstParams);
  let ch: Channels = {
    lights: initChannel(t0.lights, first.model.cursor, CHANNEL_RAMP_MS.lights),
    beacon: initChannel(t0.beacon, first.model.cursor, CHANNEL_RAMP_MS.beacon),
    glow: initChannel(t0.glow, first.model.cursor, CHANNEL_RAMP_MS.glow),
  };
  const times = stepTimes(seq);
  const end = (times[times.length - 1] as number) + tailMs;
  let params = firstParams;
  let next = 1;
  hooks.onUpdate?.(0, first.model, ch);
  // One tick past `end`, so a step at the very end is applied before the loop stops.
  for (let k = 0; (k - 1) * TICK_MS <= end; k += 1) {
    const g = k * TICK_MS;
    while (next < seq.steps.length && (times[next] as number) <= g) {
      const s = seq.steps[next] as ModelSequence['steps'][number];
      const at = times[next] as number;
      params = toVisualParams(s.model);
      ch = update(ch, params, s.model.cursor, at);
      hooks.onUpdate?.(at, s.model, ch);
      next += 1;
    }
    ch = step(ch, g);
    hooks.onTick?.(g, params, ch, levelsAt(ch, params, g));
  }
  return ch;
}
