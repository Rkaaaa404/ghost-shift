import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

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

let created: FakeAudioContext[] = [];
class TrackedContext extends FakeAudioContext {
  constructor() {
    super();
    created.push(this);
  }
}

const AudioSpy = vi.fn();

async function freshEngine(): Promise<import("./soundEngine").SoundEngine> {
  vi.resetModules();
  const mod = await import("./soundEngine");
  return new mod.SoundEngine();
}

const nodeCount = (): number => created.reduce((sum, c) => sum + c.nodes.length, 0);
const ctxOf = (): FakeAudioContext => created[0];

beforeEach(() => {
  created = [];
  AudioSpy.mockClear();
  vi.useFakeTimers();
  vi.stubGlobal("window", {
    AudioContext: TrackedContext,
    addEventListener: vi.fn(),
    setInterval,
    clearInterval,
  });
  vi.stubGlobal("Audio", AudioSpy);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("SoundEngine", () => {
  it("never constructs Audio across every public method, muted or not", async () => {
    const e = await freshEngine();
    const run = (): void => {
      e.unlockFromGesture();
      e.startCalmTheme();
      e.stopCalmTheme();
      e.startAmbientHum();
      e.stopAmbientHum();
      e.startChaseBgm();
      e.stopChaseBgm();
      e.playDoorOpenClose();
      e.playDoorChime();
      e.playClick();
      e.playPhonePing();
      e.playPowerCut();
      e.playCrashThud();
      e.playHeartbeat();
      e.playFootstep(true);
      e.playSiren();
      for (const k of ["stinger", "knock", "creak", "shriek"] as const) e.playJumpscare(k);
      e.toggleRadioStatic();
      e.toggleRadioStatic();
      e.playCoffeePour();
      e.stopAll();
    };
    run();
    e.setMuted(true);
    run();
    expect(AudioSpy).not.toHaveBeenCalled();
  });

  it("startChaseBgm is idempotent and stopChaseBgm is safe twice", async () => {
    const e = await freshEngine();
    e.unlockFromGesture();
    e.startChaseBgm();
    e.startChaseBgm();
    const drones = ctxOf().nodes.filter(
      (n) => n.kind === "osc" && n.type === "sawtooth" && (n.frequency.writes[0] === 110 || n.frequency.writes[0] === 116.54),
    );
    expect(drones).toHaveLength(2);
    expect(() => {
      e.stopChaseBgm();
      e.stopChaseBgm();
    }).not.toThrow();
  });

  it("creates zero nodes while muted", async () => {
    const e = await freshEngine();
    e.setMuted(true);
    e.startChaseBgm();
    e.playDoorOpenClose();
    e.playJumpscare("shriek");
    expect(nodeCount()).toBe(0);
  });

  it("creates zero nodes before the first gesture", async () => {
    const e = await freshEngine();
    e.startChaseBgm();
    e.playDoorOpenClose();
    e.playJumpscare("stinger");
    expect(nodeCount()).toBe(0);
  });

  it("debounces jumpscares at 0.20 s on ctx.currentTime", async () => {
    const e = await freshEngine();
    e.unlockFromGesture();
    e.playJumpscare("stinger");
    const first = ctxOf().nodes.length;
    e.playJumpscare("stinger");
    expect(ctxOf().nodes.length).toBe(first);
    ctxOf().currentTime += 0.25;
    e.playJumpscare("stinger");
    expect(ctxOf().nodes.length).toBeGreaterThan(first);
  });

  it("debounces doors at 0.15 s on ctx.currentTime", async () => {
    const e = await freshEngine();
    e.unlockFromGesture();
    e.playDoorOpenClose();
    const first = ctxOf().nodes.length;
    ctxOf().currentTime += 0.1;
    e.playDoorOpenClose();
    expect(ctxOf().nodes.length).toBe(first);
    ctxOf().currentTime += 0.1;
    e.playDoorOpenClose();
    expect(ctxOf().nodes.length).toBeGreaterThan(first);
  });

  it("creates a single sfx compressor bus", async () => {
    const e = await freshEngine();
    e.unlockFromGesture();
    e.playDoorOpenClose();
    ctxOf().currentTime += 1;
    e.playJumpscare("knock");
    e.startChaseBgm();
    expect(ctxOf().nodes.filter((n) => n.kind === "compressor")).toHaveLength(1);
  });

  it("static guard: no /audio/ URL and no new Audio(", () => {
    const src = readFileSync("src/audio/soundEngine.ts", "utf8");
    expect(src).not.toContain("/audio/");
    expect(src).not.toContain("new Audio(");
  });
});

describe("gesture replay and calm theme", () => {
  const gesture = (type: string): (() => void) => {
    const calls = (window.addEventListener as unknown as Mock).mock.calls.filter(([t]) => t === type);
    return calls[calls.length - 1][1] as () => void;
  };
  const allNodes = (): FakeNode[] => created.flatMap((c) => c.nodes);
  const pads = (): FakeNode[] =>
    allNodes().filter(
      (n) => n.kind === "gain" && n.gain.writes.length === 4 && n.gain.writes[1] === 0.16 && n.gain.writes[2] === 0.16,
    );
  const advance = (ms: number): void => {
    vi.advanceTimersByTime(ms);
  };

  it("1. registers pointerdown/pointerup/touchend/keydown without once", async () => {
    await freshEngine();
    const calls = (window.addEventListener as unknown as Mock).mock.calls as [string, unknown, { once?: boolean }?][];
    for (const type of ["pointerdown", "pointerup", "touchend", "keydown"]) {
      const matching = calls.filter(([t]) => t === type);
      expect(matching.length).toBeGreaterThan(0);
      for (const [, , opts] of matching) expect(opts?.once).toBeUndefined();
    }
  });

  it("2. defers calm + hum until the first gesture", async () => {
    const e = await freshEngine();
    e.startAmbientHum();
    e.startCalmTheme();
    expect(nodeCount()).toBe(0);
    gesture("pointerdown")();
    expect(created).toHaveLength(1);
    const nodes = ctxOf().nodes;
    expect(nodes.some((n) => n.kind === "osc" && n.frequency.value === 58)).toBe(true);
    expect(nodes.filter((n) => n.kind === "compressor")).toHaveLength(1);
    expect(nodes.some((n) => n.kind === "gain" && n.gain.writes.includes(0.16))).toBe(true);
  });

  it("3. defers chase until the first gesture", async () => {
    const e = await freshEngine();
    e.startChaseBgm();
    expect(nodeCount()).toBe(0);
    gesture("keydown")();
    const drones = ctxOf().nodes.filter(
      (n) => n.kind === "osc" && (n.frequency.writes[0] === 110 || n.frequency.writes[0] === 116.54),
    );
    expect(drones.length).toBeGreaterThanOrEqual(2);
    expect(ctxOf().nodes.some((n) => n.kind === "gain" && n.gain.writes.includes(0.16))).toBe(false);
  });

  it("4. pads overlap with a 2800 ms period", async () => {
    const e = await freshEngine();
    e.unlockFromGesture();
    e.startCalmTheme();
    expect(pads()).toHaveLength(1);
    advance(2800);
    expect(pads()).toHaveLength(2);
    for (const m of pads()) expect(m.gain.writes).toEqual([0.0001, 0.16, 0.16, 0.0001]);
  });

  it("5. caps every voice gain at 0.35 across pads and keypad beeps", async () => {
    const e = await freshEngine();
    e.unlockFromGesture();
    e.startCalmTheme();
    advance(2800);
    advance(2800);
    for (const k of ["digit", "ok", "err"] as const) e.playKeypadBeep(k);
    const gains = allNodes().filter((n) => n.kind === "gain" && !n.isModulator);
    expect(gains.length).toBeGreaterThan(0);
    for (const g of gains) for (const w of g.gain.writes) expect(w).toBeLessThanOrEqual(0.35);
  });

  it("6. stopCalmTheme releases every active voice within 0.35 s", async () => {
    const e = await freshEngine();
    e.unlockFromGesture();
    e.startCalmTheme();
    advance(2800);
    ctxOf().currentTime = 1;
    e.stopCalmTheme();
    const oscs = ctxOf().nodes.filter((n) => n.kind === "osc");
    expect(oscs.length).toBeGreaterThan(0);
    for (const o of oscs) expect(o.stops[o.stops.length - 1]).toBeLessThanOrEqual(1.35 + 1e-9);
    expect(e.getMusicIntent()).toBe("none");
  });

  it("7. mute keeps intent and unmute replays it", async () => {
    const e = await freshEngine();
    e.unlockFromGesture();
    e.startCalmTheme();
    e.setMuted(true);
    expect(e.getMusicIntent()).toBe("calm");
    const before = nodeCount();
    advance(5600);
    expect(nodeCount()).toBe(before);
    e.setMuted(false);
    expect(nodeCount()).toBeGreaterThan(before);
  });

  it("8. stopChaseBgm keeps calm intent; startChaseBgm takes over and clears the calm timer", async () => {
    const e = await freshEngine();
    e.unlockFromGesture();
    e.startCalmTheme();
    e.stopChaseBgm();
    expect(e.getMusicIntent()).toBe("calm");
    e.startChaseBgm();
    expect(e.getMusicIntent()).toBe("chase");
    const before = pads().length;
    advance(2800);
    expect(pads()).toHaveLength(before);
  });

  it("9. keypad beep is gated by gesture and mute", async () => {
    const e = await freshEngine();
    e.playKeypadBeep("digit");
    expect(nodeCount()).toBe(0);
    e.setMuted(true);
    gesture("pointerdown")();
    e.playKeypadBeep("digit");
    expect(nodeCount()).toBe(0);
    e.setMuted(false);
    gesture("pointerdown")();
    e.playKeypadBeep("digit");
    expect(nodeCount()).toBeGreaterThan(0);
  });

  it("10. a gesture while muted creates no context", async () => {
    const e = await freshEngine();
    e.setMuted(true);
    gesture("pointerdown")();
    expect(created).toHaveLength(0);
  });
});
