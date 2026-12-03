/**
 * Procedural one-shot voices and the chase loop. 100 % Web Audio, no files.
 * Every voice-level GainNode peaks at <= MAX_VOICE_GAIN (0.35); the chase bus
 * peaks at <= 0.8. All one-shots return their end time on the ctx clock.
 */
import { nextUint32 } from "../ghost/sim/prng";

export const MAX_VOICE_GAIN = 0.35;
const FLOOR = 0.0001;
const NOISE_SEED = 4747;

/** (offset seconds, value) keyframes. First is set, the rest ramp exponentially. */
type Points = readonly (readonly [number, number])[];

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** 1 s deterministic mono white noise, cached per context. */
export function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseBuffers.get(ctx);
  if (cached) return cached;
  const len = Math.max(1, Math.floor(ctx.sampleRate));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let state = NOISE_SEED;
  for (let i = 0; i < len; i++) {
    const draw = nextUint32(state);
    state = draw.state;
    data[i] = (draw.value / 0xffffffff) * 2 - 1;
  }
  noiseBuffers.set(ctx, buf);
  return buf;
}

function applyPoints(param: AudioParam, t0: number, pts: Points): void {
  pts.forEach(([off, v], i) => {
    if (i === 0) param.setValueAtTime(v, t0 + off);
    else param.exponentialRampToValueAtTime(v, t0 + off);
  });
}

function releaseOnEnd(source: AudioScheduledSourceNode, nodes: readonly AudioNode[]): void {
  source.onended = () => {
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {
        // already disconnected
      }
    }
  };
}

function envelope(
  ctx: BaseAudioContext,
  t0: number,
  dur: number,
  peak: number,
  attack: number,
): GainNode {
  if (peak > MAX_VOICE_GAIN) throw new RangeError(`voice gain ${peak} > ${MAX_VOICE_GAIN}`);
  const g = ctx.createGain();
  g.gain.setValueAtTime(FLOOR, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(FLOOR, t0 + dur);
  return g;
}

interface FilterSpec {
  readonly type: BiquadFilterType;
  readonly freq: Points;
  readonly q?: number;
}

function makeFilter(ctx: BaseAudioContext, t0: number, spec: FilterSpec): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = spec.type;
  if (spec.q !== undefined) f.Q.setValueAtTime(spec.q, t0);
  applyPoints(f.frequency, t0, spec.freq);
  return f;
}

interface ToneSpec {
  readonly type: OscillatorType;
  readonly t0: number;
  readonly dur: number;
  readonly pitch: Points;
  readonly peak: number;
  readonly attack: number;
  readonly detuneCents?: number;
  readonly filter?: FilterSpec;
  /** Amplitude modulation: LFO adds +-(depth * peak) to the envelope gain. */
  readonly am?: { readonly hz: number; readonly depth: number; readonly wave: OscillatorType };
  readonly vibrato?: { readonly hz: number; readonly depthHz: number };
}

function tone(ctx: BaseAudioContext, out: AudioNode, s: ToneSpec): number {
  const end = s.t0 + s.dur;
  const osc = ctx.createOscillator();
  osc.type = s.type;
  applyPoints(osc.frequency, s.t0, s.pitch);
  if (s.detuneCents !== undefined) osc.detune.setValueAtTime(s.detuneCents, s.t0);
  const amp = envelope(ctx, s.t0, s.dur, s.peak, s.attack);
  const nodes: AudioNode[] = [osc, amp];
  const sources: AudioScheduledSourceNode[] = [osc];
  if (s.filter) {
    const f = makeFilter(ctx, s.t0, s.filter);
    osc.connect(f);
    f.connect(amp);
    nodes.push(f);
  } else {
    osc.connect(amp);
  }
  amp.connect(out);
  if (s.am) {
    const lfo = ctx.createOscillator();
    lfo.type = s.am.wave;
    lfo.frequency.setValueAtTime(s.am.hz, s.t0);
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(s.am.depth * s.peak, s.t0);
    lfo.connect(depth);
    depth.connect(amp.gain);
    nodes.push(lfo, depth);
    sources.push(lfo);
  }
  if (s.vibrato) {
    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(s.vibrato.hz, s.t0);
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(s.vibrato.depthHz, s.t0);
    lfo.connect(depth);
    depth.connect(osc.frequency);
    nodes.push(lfo, depth);
    sources.push(lfo);
  }
  for (const src of sources) {
    src.start(s.t0);
    src.stop(end);
  }
  releaseOnEnd(osc, nodes);
  return end;
}

function noise(
  ctx: BaseAudioContext,
  out: AudioNode,
  t0: number,
  dur: number,
  filter: FilterSpec,
  peak: number,
  attack = 0.002,
): number {
  const end = t0 + dur;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  src.loop = true;
  const f = makeFilter(ctx, t0, filter);
  const amp = envelope(ctx, t0, dur, peak, Math.min(attack, dur / 2));
  src.connect(f);
  f.connect(amp);
  amp.connect(out);
  src.start(t0);
  src.stop(end);
  releaseOnEnd(src, [src, f, amp]);
  return end;
}

function latch(ctx: BaseAudioContext, out: AudioNode, t0: number): number {
  const a = noise(ctx, out, t0, 0.025, { type: "bandpass", freq: [[0, 2400]], q: 6 }, 0.18, 0.002);
  const b = tone(ctx, out, {
    type: "triangle",
    t0,
    dur: 0.04,
    pitch: [[0, 1100], [0.04, 320]],
    peak: 0.08,
    attack: 0.002,
  });
  return Math.max(a, b);
}

/** latch -> creak -> thud -> latch. Ends <= t0 + 1.45. */
export function playDoorSequence(ctx: BaseAudioContext, out: AudioNode, t0: number): number {
  let end = latch(ctx, out, t0);
  end = Math.max(
    end,
    tone(ctx, out, {
      type: "sawtooth",
      t0: t0 + 0.08,
      dur: 0.95,
      pitch: [[0, 95], [0.45, 150], [0.95, 110]],
      peak: 0.12,
      attack: 0.06,
      filter: { type: "bandpass", freq: [[0, 700], [0.45, 1500], [0.95, 1000]], q: 8 },
      am: { hz: 22, depth: 0.5, wave: "square" },
    }),
  );
  end = Math.max(
    end,
    tone(ctx, out, {
      type: "triangle",
      t0: t0 + 1.12,
      dur: 0.22,
      pitch: [[0, 72], [0.22, 36]],
      peak: 0.3,
      attack: 0.004,
    }),
    noise(ctx, out, t0 + 1.12, 0.15, { type: "lowpass", freq: [[0, 180]] }, 0.2),
    latch(ctx, out, t0 + 1.2),
  );
  return end;
}

const STINGER_FREQS: readonly number[] = [55, 58.27, 110, 233.08, 349.23, 466.16];

/** Dissonant saw cluster + noise burst + sub. Ends <= t0 + 1.45. */
export function playStingerHit(
  ctx: BaseAudioContext,
  out: AudioNode,
  t0: number,
  opts: { readonly low?: boolean } = {},
): number {
  const freqs = opts.low ? STINGER_FREQS.slice(0, 3) : STINGER_FREQS;
  let end = t0;
  freqs.forEach((f, i) => {
    end = Math.max(
      end,
      tone(ctx, out, {
        type: "sawtooth",
        t0,
        dur: 1.4,
        pitch: [[0, f]],
        peak: 0.05,
        attack: 0.004,
        detuneCents: i % 2 === 0 ? 7 : -7,
        filter: { type: "lowpass", freq: [[0, 5200], [0.9, 700]] },
      }),
    );
  });
  end = Math.max(
    end,
    noise(ctx, out, t0, 0.25, { type: "highpass", freq: [[0, 2000]] }, 0.12),
    tone(ctx, out, { type: "sine", t0, dur: 0.6, pitch: [[0, 41]], peak: 0.25, attack: 0.005 }),
  );
  return end;
}

/** Three knocks at 0, 0.24, 0.46 s. Ends <= t0 + 0.60. */
export function playKnockTriplet(ctx: BaseAudioContext, out: AudioNode, t0: number): number {
  let end = t0;
  for (const off of [0, 0.24, 0.46]) {
    end = Math.max(
      end,
      tone(ctx, out, {
        type: "sine",
        t0: t0 + off,
        dur: 0.09,
        pitch: [[0, 140], [0.09, 70]],
        peak: 0.28,
        attack: 0.002,
      }),
      noise(ctx, out, t0 + off, 0.07, { type: "lowpass", freq: [[0, 400]] }, 0.2),
    );
  }
  return end;
}

/** Slow, low door creak with a sub swell. Ends <= t0 + 1.60. */
export function playCreakScare(ctx: BaseAudioContext, out: AudioNode, t0: number): number {
  return Math.max(
    tone(ctx, out, {
      type: "sawtooth",
      t0,
      dur: 1.4,
      pitch: [[0, 70], [0.7, 120], [1.4, 85]],
      peak: 0.14,
      attack: 0.25,
      filter: { type: "bandpass", freq: [[0, 600], [1.4, 1300]], q: 8 },
      am: { hz: 18, depth: 0.5, wave: "square" },
    }),
    tone(ctx, out, { type: "sine", t0, dur: 1.2, pitch: [[0, 41]], peak: 0.18, attack: 0.6 }),
  );
}

/** Rising vibrato shriek over sub thump. Ends <= t0 + 1.20. */
export function playShriek(ctx: BaseAudioContext, out: AudioNode, t0: number): number {
  let end = t0;
  const layers: readonly (readonly [OscillatorType, number])[] = [
    ["sawtooth", 1180],
    ["square", 1245],
    ["sawtooth", 1870],
  ];
  for (const [type, f] of layers) {
    end = Math.max(
      end,
      tone(ctx, out, {
        type,
        t0,
        dur: 1.0,
        pitch: [[0, f], [0.7, f * 1.35]],
        peak: 0.14,
        attack: 0.02,
        filter: { type: "bandpass", freq: [[0, 2300]], q: 3 },
        vibrato: { hz: 11, depthHz: 70 },
      }),
    );
  }
  end = Math.max(
    end,
    noise(ctx, out, t0, 0.5, { type: "highpass", freq: [[0, 3500]] }, 0.1),
    tone(ctx, out, { type: "sine", t0, dur: 0.5, pitch: [[0, 45]], peak: 0.25, attack: 0.005 }),
  );
  return end;
}

// ---------------------------------------------------------------- ChaseLoop

const BPM = 132;
const STEP = 60 / BPM / 4; // 16th note, 0.1136 s
const STEPS = 64;
const LOOKAHEAD = 0.12;
const TICK_MS = 25;
const BASS_NOTES: readonly number[] = [55.0, 55.0, 58.27, 51.91];
const BUS_PEAK = 0.8;

type Timers = Pick<typeof globalThis, "setInterval" | "clearInterval" | "setTimeout">;

export class ChaseLoop {
  private readonly ctx: BaseAudioContext;
  private readonly out: AudioNode;
  private readonly timers: Timers;
  private bus: GainNode | null = null;
  private drones: OscillatorNode[] = [];
  private lfo: OscillatorNode | null = null;
  private droneNodes: AudioNode[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private step = 0;

  constructor(ctx: BaseAudioContext, out: AudioNode, timers: Timers = globalThis) {
    this.ctx = ctx;
    this.out = out;
    this.timers = timers;
  }

  get running(): boolean {
    return this.timer !== null;
  }

  start(): void {
    if (this.timer !== null) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, now);
    bus.gain.linearRampToValueAtTime(BUS_PEAK, now + 1.5);
    bus.connect(this.out);
    this.bus = bus;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(380, now);
    filter.Q.setValueAtTime(2, now);
    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.03, now);
    filter.connect(droneGain);
    droneGain.connect(bus);

    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(0.13, now);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(120, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);
    lfo.start(now);
    this.lfo = lfo;

    this.drones = [110, 116.54].map((f) => {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f, now);
      o.connect(filter);
      o.start(now);
      return o;
    });
    this.droneNodes = [filter, droneGain, lfoDepth];

    this.step = 0;
    this.nextStepTime = now + 0.06;
    this.timer = this.timers.setInterval(() => this.tick(), TICK_MS);
  }

  stop(fadeSec = 0.3): void {
    if (this.timer === null) return;
    this.timers.clearInterval(this.timer);
    this.timer = null;
    const bus = this.bus;
    if (!bus) return;
    const now = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(Math.min(bus.gain.value, BUS_PEAK), now);
    bus.gain.linearRampToValueAtTime(FLOOR, now + fadeSec);
    const stopAt = now + fadeSec + 0.05;
    const sources = [...this.drones, ...(this.lfo ? [this.lfo] : [])];
    for (const s of sources) {
      try {
        s.stop(stopAt);
      } catch {
        // already stopped
      }
    }
    const toDisconnect: AudioNode[] = [bus, ...sources, ...this.droneNodes];
    this.timers.setTimeout(() => {
      for (const n of toDisconnect) {
        try {
          n.disconnect();
        } catch {
          // already disconnected
        }
      }
    }, fadeSec * 1000 + 100);
    this.bus = null;
    this.drones = [];
    this.lfo = null;
    this.droneNodes = [];
  }

  private tick(): void {
    if (this.timer === null || !this.bus) return;
    const now = this.ctx.currentTime;
    if (this.nextStepTime < now - 0.05) this.nextStepTime = now + 0.05; // R5.4 resync
    while (this.nextStepTime < now + LOOKAHEAD) {
      this.scheduleStep(this.step, this.nextStepTime, this.bus);
      this.nextStepTime += STEP;
      this.step = (this.step + 1) % STEPS;
    }
  }

  private scheduleStep(step: number, t: number, bus: AudioNode): void {
    const ctx = this.ctx;
    const pos = step % 16;
    const kickPeak = pos === 0 || pos === 8 ? 0.3 : pos === 2 || pos === 10 ? 0.18 : 0;
    if (kickPeak > 0) {
      tone(ctx, bus, {
        type: "sine",
        t0: t,
        dur: 0.22,
        pitch: [[0, 58], [0.22, 34]],
        peak: kickPeak,
        attack: 0.004,
      });
    }
    if (step % 2 === 0) {
      const note = BASS_NOTES[Math.floor(step / 16) % 4];
      tone(ctx, bus, {
        type: "sawtooth",
        t0: t,
        dur: 0.1,
        pitch: [[0, note]],
        peak: 0.09,
        attack: 0.005,
        filter: { type: "lowpass", freq: [[0, 900], [0.09, 160]] },
      });
    }
    if (pos === 4 || pos === 12) {
      noise(ctx, bus, t, 0.03, { type: "highpass", freq: [[0, 6500]] }, 0.05);
    }
    if (step === 48) {
      noise(ctx, bus, t, 1.2, { type: "bandpass", freq: [[0, 400], [1.2, 2400]] }, 0.04, 0.3);
    }
  }
}

// ---------------------------------------------------------------- Calm + keypad voices

export const CALM_PAD = {
  peak: 0.16, attack: 1.2, holdUntil: 3.2, dur: 5.0,
  lowpassHz: 720, rootGain: 0.3, partialGain: 0.12, detuneCents: 6,
  subPeak: 0.12, subLowpassHz: 160,
} as const;
export const CALM_BELL = { peak: 0.07, decay: 1.8, partialRatio: 2.76, partialGain: 0.3, lowpassHz: 3200 } as const;
export const CALM_RELEASE_S = 0.3;

export interface CalmVoiceHandle {
  readonly end: number;
  /** Fades every envelope to FLOOR by at + 0.3 s and stops sources by at + 0.35 s. */
  release(at: number): void;
}

function padEnvelope(ctx: BaseAudioContext, t0: number, peak: number): GainNode {
  if (peak > MAX_VOICE_GAIN) throw new RangeError(`voice gain ${peak} > ${MAX_VOICE_GAIN}`);
  const g = ctx.createGain();
  g.gain.setValueAtTime(FLOOR, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + CALM_PAD.attack);
  g.gain.setValueAtTime(peak, t0 + CALM_PAD.holdUntil);
  g.gain.exponentialRampToValueAtTime(FLOOR, t0 + CALM_PAD.dur);
  return g;
}

function makeHandle(end: number, envs: GainNode[], sources: AudioScheduledSourceNode[]): CalmVoiceHandle {
  return {
    end,
    release(at: number): void {
      for (const g of envs) {
        g.gain.cancelScheduledValues(at);
        g.gain.setValueAtTime(Math.min(g.gain.value, MAX_VOICE_GAIN), at);
        g.gain.linearRampToValueAtTime(FLOOR, at + CALM_RELEASE_S);
      }
      for (const s of sources) {
        try { s.stop(at + CALM_RELEASE_S + 0.05); } catch { /* already stopped */ }
      }
    },
  };
}

export function playCalmPad(ctx: BaseAudioContext, out: AudioNode, t0: number, chord: readonly number[]): CalmVoiceHandle {
  const end = t0 + CALM_PAD.dur;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(CALM_PAD.lowpassHz, t0);
  filter.Q.setValueAtTime(0.7, t0);
  const master = padEnvelope(ctx, t0, CALM_PAD.peak);
  filter.connect(master);
  master.connect(out);

  const sources: OscillatorNode[] = [];
  const mixes: GainNode[] = [];
  chord.forEach((f, i) => {
    const o = ctx.createOscillator();
    o.type = i === 0 ? "triangle" : "sine";
    o.frequency.setValueAtTime(f, t0);
    o.detune.setValueAtTime(i % 2 === 0 ? -CALM_PAD.detuneCents : CALM_PAD.detuneCents, t0);
    const mix = ctx.createGain();
    mix.gain.setValueAtTime(i === 0 ? CALM_PAD.rootGain : CALM_PAD.partialGain, t0);
    o.connect(mix);
    mix.connect(filter);
    o.start(t0 + i * 0.06);
    o.stop(end + 0.02);
    sources.push(o);
    mixes.push(mix);
  });

  const sub = ctx.createOscillator();
  sub.type = "sine";
  sub.frequency.setValueAtTime(chord[0] / 2, t0);
  const subFilter = ctx.createBiquadFilter();
  subFilter.type = "lowpass";
  subFilter.frequency.setValueAtTime(CALM_PAD.subLowpassHz, t0);
  const subEnv = padEnvelope(ctx, t0, CALM_PAD.subPeak);
  sub.connect(subFilter);
  subFilter.connect(subEnv);
  subEnv.connect(out);
  sub.start(t0);
  sub.stop(end + 0.02);
  sources.push(sub);

  releaseOnEnd(sub, [filter, master, subFilter, subEnv, ...mixes, ...sources]);
  return makeHandle(end, [master, subEnv], sources);
}

/** Sparse bell: fundamental + inharmonic 2.76x partial, ~1.8 s decay. */
export function playCelestaNote(ctx: BaseAudioContext, out: AudioNode, t0: number, freq: number): CalmVoiceHandle {
  const end = t0 + CALM_BELL.decay;
  const env = envelope(ctx, t0, CALM_BELL.decay, CALM_BELL.peak, 0.004);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(CALM_BELL.lowpassHz, t0);
  lp.connect(env);
  env.connect(out);
  const fund = ctx.createOscillator();
  fund.type = "sine";
  fund.frequency.setValueAtTime(freq, t0);
  fund.connect(lp);
  const part = ctx.createOscillator();
  part.type = "sine";
  part.frequency.setValueAtTime(freq * CALM_BELL.partialRatio, t0);
  const partMix = ctx.createGain();
  partMix.gain.setValueAtTime(CALM_BELL.partialGain, t0);
  part.connect(partMix);
  partMix.connect(lp);
  for (const o of [fund, part]) { o.start(t0); o.stop(end + 0.02); }
  releaseOnEnd(fund, [env, lp, fund, part, partMix]);
  return makeHandle(end, [env], [fund, part]);
}

export type KeypadBeepKind = "digit" | "ok" | "err";

/** Returns the end time on the ctx clock. Peaks: digit 0.12, ok 0.14, err 0.18. */
export function playKeypadTone(ctx: BaseAudioContext, out: AudioNode, t0: number, kind: KeypadBeepKind): number {
  switch (kind) {
    case "digit": // DTMF-like pair
      tone(ctx, out, { type: "sine", t0, dur: 0.09, pitch: [[0, 770]], peak: 0.12, attack: 0.003 });
      return tone(ctx, out, { type: "sine", t0, dur: 0.09, pitch: [[0, 1336]], peak: 0.12, attack: 0.003 });
    case "ok": // rising two-tone + shackle clunk
      tone(ctx, out, { type: "sine", t0, dur: 0.12, pitch: [[0, 1046.5]], peak: 0.14, attack: 0.004 });
      noise(ctx, out, t0 + 0.05, 0.06, { type: "lowpass", freq: [[0, 900]] }, 0.1);
      return tone(ctx, out, { type: "sine", t0: t0 + 0.11, dur: 0.28, pitch: [[0, 1568]], peak: 0.14, attack: 0.004 });
    case "err": { // two beating square pulses
      let end = t0;
      for (const off of [0, 0.22]) {
        for (const f of [146.8, 155.6]) {
          end = Math.max(end, tone(ctx, out, {
            type: "square", t0: t0 + off, dur: 0.18, pitch: [[0, f]], peak: 0.18, attack: 0.004,
            filter: { type: "lowpass", freq: [[0, 1100]] },
          }));
        }
      }
      return end;
    }
  }
}
