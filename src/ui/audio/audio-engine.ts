/** The slice of the Web Audio API the engine uses, so tests can stub it. */
export interface AudioNodeLike {
  connect(destination: unknown): unknown;
}
export interface OscillatorLike extends AudioNodeLike {
  type: string;
  frequency: { setValueAtTime(value: number, time: number): unknown };
  start(when?: number): void;
  stop(when?: number): void;
}
export interface GainLike extends AudioNodeLike {
  gain: {
    setValueAtTime(value: number, time: number): unknown;
    linearRampToValueAtTime(value: number, time: number): unknown;
  };
}
export interface AudioContextLike {
  readonly currentTime: number;
  readonly destination: unknown;
  readonly state?: string;
  resume?(): Promise<void> | void;
  close?(): Promise<void> | void;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
}

/** Low default volume (Should 23.1). */
export const AUDIO_VOLUME = 0.05;

/**
 * Sound for the shell (Should 23.1), synthesized with Web Audio so no asset
 * file ships. The engine starts off and never touches the audio API before
 * `setEnabled(true)`, which the caller makes from a user gesture. While off,
 * `klaxon` and `cue` do nothing.
 */
export interface AudioEngine {
  /** True when the browser can play sound at all. */
  readonly available: boolean;
  readonly enabled: boolean;
  /** Call from a user gesture. Creates the audio context on first use. */
  setEnabled(on: boolean): void;
  /** The cold-open alarm: two alternating tones. */
  klaxon(): void;
  /** A short blip for stepping across an alarm. */
  cue(): void;
}

type Tone = readonly [frequency: number, start: number, length: number];

const KLAXON: readonly Tone[] = [
  [660, 0, 0.35],
  [440, 0.4, 0.35],
  [660, 0.8, 0.35],
  [440, 1.2, 0.35],
];
const CUE: readonly Tone[] = [[880, 0, 0.12]];

export function createAudioEngine(
  factory: (() => AudioContextLike) | null,
): AudioEngine {
  let enabled = false;
  let context: AudioContextLike | null = null;

  function ensure(): AudioContextLike | null {
    if (factory === null) return null;
    if (context === null) {
      try {
        context = factory();
      } catch {
        return null;
      }
    }
    return context;
  }

  function play(tones: readonly Tone[]): void {
    if (!enabled) return;
    const ctx = context;
    if (ctx === null) return;
    try {
      const base = ctx.currentTime;
      for (const [frequency, start, length] of tones) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(frequency, base + start);
        gain.gain.setValueAtTime(0, base + start);
        gain.gain.linearRampToValueAtTime(AUDIO_VOLUME, base + start + 0.01);
        gain.gain.linearRampToValueAtTime(0, base + start + length);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(base + start);
        osc.stop(base + start + length + 0.02);
      }
    } catch {
      // Sound is decoration: a failure never reaches the player.
    }
  }

  return {
    available: factory !== null,
    get enabled() {
      return enabled;
    },
    setEnabled(on) {
      if (on) {
        const ctx = ensure();
        if (ctx === null) return;
        try {
          void ctx.resume?.();
        } catch {
          // Ignored: see play().
        }
      }
      enabled = on;
    },
    klaxon: () => play(KLAXON),
    cue: () => play(CUE),
  };
}

/** The factory for the browser, or null where Web Audio is missing. */
export function browserAudioFactory(): (() => AudioContextLike) | null {
  if (typeof AudioContext === 'undefined') return null;
  return () => new AudioContext() as unknown as AudioContextLike;
}
