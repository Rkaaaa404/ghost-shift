import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CALM_BELL,
  CALM_PAD,
  ChaseLoop,
  MAX_VOICE_GAIN,
  getNoiseBuffer,
  playCreakScare,
  playCalmPad,
  playCelestaNote,
  playDoorSequence,
  playKeypadTone,
  playKnockTriplet,
  playShriek,
  playStingerHit,
} from "./synthVoices";

class FakeParam {
  value = 0;
  readonly writes: number[] = [];
  setValueAtTime(v: number, _t: number): this {
    this.value = v;
    this.writes.push(v);
    return this;
  }
  linearRampToValueAtTime(v: number, _t: number): this {
    this.writes.push(v);
    return this;
  }
  exponentialRampToValueAtTime(v: number, _t: number): this {
    this.writes.push(v);
    return this;
  }
  setTargetAtTime(v: number, _t: number, _c: number): this {
    this.writes.push(v);
    return this;
  }
  cancelScheduledValues(_t: number): this {
    return this;
  }
}

class FakeNode {
  readonly kind: string;
  isModulator = false;
  starts: number[] = [];
  stops: number[] = [];
  type = "";
  loop = false;
  buffer: unknown = null;
  onended: (() => void) | null = null;
  readonly gain = new FakeParam();
  readonly frequency = new FakeParam();
  readonly detune = new FakeParam();
  readonly Q = new FakeParam();
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
  constructor(
    kind: string,
    owner: FakeAudioContext,
  ) {
    this.kind = kind;
    owner.nodes.push(this);
  }
  connect(target: unknown): unknown {
    if (target instanceof FakeParam && this.kind === "gain") this.isModulator = true;
    return target;
  }
  disconnect(): void {}
  start(t = 0): void {
    this.starts.push(t);
  }
  stop(t = 0): void {
    this.stops.push(t);
  }
}

class FakeAudioContext {
  currentTime = 0;
  state = "running";
  sampleRate = 8000;
  readonly nodes: FakeNode[] = [];
  readonly destination = new FakeNode("destination", this);
  constructor() {
    this.nodes.length = 0;
  }
  resume(): Promise<void> {
    return Promise.resolve();
  }
  createOscillator(): FakeNode {
    return new FakeNode("osc", this);
  }
  createGain(): FakeNode {
    return new FakeNode("gain", this);
  }
  createBiquadFilter(): FakeNode {
    return new FakeNode("filter", this);
  }
  createBufferSource(): FakeNode {
    return new FakeNode("source", this);
  }
  createDynamicsCompressor(): FakeNode {
    return new FakeNode("compressor", this);
  }
  createBuffer(_ch: number, len: number, _rate: number): { getChannelData(i: number): Float32Array } {
    const data = new Float32Array(len);
    return { getChannelData: () => data };
  }
  asCtx(): BaseAudioContext {
    return this as unknown as BaseAudioContext;
  }
}

function maxVoiceGain(ctx: FakeAudioContext): number {
  let max = 0;
  for (const n of ctx.nodes) {
    if (n.kind === "gain" && !n.isModulator) max = Math.max(max, ...n.gain.writes);
  }
  return max;
}

function maxStop(ctx: FakeAudioContext): number {
  return Math.max(...ctx.nodes.flatMap((n) => n.stops));
}

function fire(ctx: FakeAudioContext, ms: number): void {
  ctx.currentTime += ms / 1000;
  vi.advanceTimersByTime(ms);
}

describe("one-shot voices", () => {
  const t0 = 1;
  const cases: readonly [string, (c: BaseAudioContext, o: AudioNode, t: number) => number, number][] = [
    ["door", playDoorSequence, 1.45],
    ["stinger", (c, o, t) => playStingerHit(c, o, t), 1.45],
    ["stinger low", (c, o, t) => playStingerHit(c, o, t, { low: true }), 1.45],
    ["knock", playKnockTriplet, 0.6],
    ["creak", playCreakScare, 1.6],
    ["shriek", playShriek, 1.2],
  ];
  for (const [name, fn, limit] of cases) {
    it(`${name}: gain <= 0.35 and ends within budget`, () => {
      const ctx = new FakeAudioContext();
      const out = ctx.destination as unknown as AudioNode;
      const end = fn(ctx.asCtx(), out, t0);
      expect(maxVoiceGain(ctx)).toBeLessThanOrEqual(0.35);
      expect(maxVoiceGain(ctx)).toBeGreaterThan(0);
      expect(maxStop(ctx)).toBeLessThanOrEqual(t0 + limit + 1e-9);
      expect(maxStop(ctx)).toBeLessThanOrEqual(t0 + 2.0);
      expect(end).toBeLessThanOrEqual(t0 + limit + 1e-9);
      expect(end).toBeGreaterThan(t0);
    });
  }
});

describe("getNoiseBuffer", () => {
  it("returns the same buffer for the same context and is deterministic", () => {
    const a = new FakeAudioContext();
    const b = new FakeAudioContext();
    const buf = getNoiseBuffer(a.asCtx());
    expect(getNoiseBuffer(a.asCtx())).toBe(buf);
    const x = getNoiseBuffer(b.asCtx()).getChannelData(0);
    expect(Array.from(x.slice(0, 16))).toEqual(Array.from(buf.getChannelData(0).slice(0, 16)));
  });
});

describe("ChaseLoop", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const bassStarts = (ctx: FakeAudioContext): number[] =>
    ctx.nodes
      .filter((n) => n.kind === "osc" && n.type === "sawtooth" && n.starts[0] > 0.01 && n.frequency.writes[0] < 60)
      .map((n) => n.starts[0]);

  const newLoop = (ctx: FakeAudioContext): ChaseLoop =>
    new ChaseLoop(ctx.asCtx(), ctx.destination as unknown as AudioNode, {
      setInterval,
      clearInterval,
      setTimeout,
    });

  it("schedules evenly spaced steps and keeps bus gain <= 1", () => {
    const ctx = new FakeAudioContext();
    const loop = newLoop(ctx);
    loop.start();
    expect(loop.running).toBe(true);
    for (let i = 0; i < 40; i++) fire(ctx, 25);
    const starts = bassStarts(ctx);
    expect(starts.length).toBeGreaterThan(4);
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i]).toBeGreaterThan(starts[i - 1]);
      expect(starts[i] - starts[i - 1]).toBeCloseTo(2 * 0.1136, 2);
    }
    expect(maxVoiceGain(ctx)).toBeLessThanOrEqual(1.0);
    const voices = ctx.nodes.filter((n) => n.kind === "gain" && !n.isModulator).slice(1);
    for (const v of voices.filter((n) => n.gain.writes.length > 0 && n.gain.writes[0] !== 0.03)) {
      expect(Math.max(...v.gain.writes)).toBeLessThanOrEqual(0.35);
    }
    loop.stop();
  });

  it("resyncs forward after a late timer without bursting", () => {
    const ctx = new FakeAudioContext();
    const loop = newLoop(ctx);
    loop.start();
    for (let i = 0; i < 8; i++) fire(ctx, 25);
    const before = new Set(ctx.nodes.flatMap((n) => n.starts)).size;
    ctx.currentTime += 5;
    vi.advanceTimersByTime(25);
    const after = new Set(ctx.nodes.flatMap((n) => n.starts));
    expect(after.size - before).toBeLessThan(3);
    expect(Math.min(...[...after].filter((t) => t > 5))).toBeGreaterThanOrEqual(5);
    loop.stop();
  });

  it("creates no nodes after stop and is safe to stop twice", () => {
    const ctx = new FakeAudioContext();
    const loop = newLoop(ctx);
    loop.start();
    for (let i = 0; i < 8; i++) fire(ctx, 25);
    loop.stop();
    loop.stop();
    expect(loop.running).toBe(false);
    const count = ctx.nodes.length;
    for (let i = 0; i < 40; i++) fire(ctx, 25);
    expect(ctx.nodes.length).toBe(count);
  });
});

describe("calm and keypad voices", () => {
  const t0 = 1;
  const out = (ctx: FakeAudioContext): AudioNode => ctx.destination as unknown as AudioNode;

  it("playCalmPad stays under the cap, uses 0.16 and 0.12, and ends at t0 + 5", () => {
    const ctx = new FakeAudioContext();
    const h = playCalmPad(ctx.asCtx(), out(ctx), t0, [110, 164.81, 220, 277.18]);
    const writes = ctx.nodes.filter((n) => n.kind === "gain" && !n.isModulator).flatMap((n) => n.gain.writes);
    expect(maxVoiceGain(ctx)).toBeLessThanOrEqual(0.35);
    expect(writes).toContain(0.16);
    expect(writes).toContain(0.12);
    expect(h.end).toBeCloseTo(t0 + 5.0, 9);
    expect(maxStop(ctx)).toBeLessThanOrEqual(t0 + 5.02 + 1e-9);
  });

  it("pad release stops every oscillator by at + 0.35", () => {
    const ctx = new FakeAudioContext();
    const h = playCalmPad(ctx.asCtx(), out(ctx), t0, [110, 164.81, 220, 277.18]);
    h.release(t0 + 1);
    const oscs = ctx.nodes.filter((n) => n.kind === "osc");
    expect(oscs.length).toBeGreaterThan(0);
    for (const o of oscs) {
      expect(o.stops[o.stops.length - 1]).toBeLessThanOrEqual(t0 + 1.35 + 1e-9);
    }
  });

  it("playCelestaNote is quiet, short, and adds a 2.76x partial", () => {
    const ctx = new FakeAudioContext();
    const f = 523.25;
    const h = playCelestaNote(ctx.asCtx(), out(ctx), t0, f);
    // Envelope gains have several writes; the single-write partial mix (0.3) is a fixed level.
    const envPeak = Math.max(
      ...ctx.nodes.filter((n) => n.kind === "gain" && n.gain.writes.length > 1).flatMap((n) => n.gain.writes),
    );
    expect(envPeak).toBeLessThanOrEqual(0.07 + 1e-9);
    expect(h.end).toBeLessThanOrEqual(t0 + 1.8 + 1e-9);
    const freqs = ctx.nodes.filter((n) => n.kind === "osc").map((n) => n.frequency.writes[0]);
    expect(freqs).toContain(f);
    expect(freqs.some((x) => Math.abs(x - 2.76 * f) < 1e-9)).toBe(true);
  });

  for (const kind of ["digit", "ok", "err"] as const) {
    it(`playKeypadTone ${kind} is audible, capped, and ends within 0.45 s`, () => {
      const ctx = new FakeAudioContext();
      const end = playKeypadTone(ctx.asCtx(), out(ctx), t0, kind);
      expect(maxVoiceGain(ctx)).toBeLessThanOrEqual(0.35);
      expect(maxVoiceGain(ctx)).toBeGreaterThan(0);
      expect(end).toBeLessThanOrEqual(t0 + 0.45 + 1e-9);
    });
  }

  it("cap constants and overlap invariant hold", () => {
    for (const v of [CALM_PAD.peak, CALM_PAD.subPeak, CALM_PAD.rootGain, CALM_BELL.peak]) {
      expect(v).toBeLessThanOrEqual(MAX_VOICE_GAIN);
    }
    expect(CALM_PAD.holdUntil).toBeLessThan(2.8 + CALM_PAD.attack);
    expect(2.8 + CALM_PAD.attack).toBeLessThan(CALM_PAD.dur);
  });
});
