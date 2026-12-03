/**
 * Audio Engine: 100 % procedural Web Audio; no external audio files (calm
 * midnight night-shift theme, hum, radio static, coffee pour, footsteps,
 * heartbeat, siren, chase loop, door and jumpscare voices).
 */
import {
  ChaseLoop,
  playCreakScare,
  playDoorSequence,
  playKnockTriplet,
  playCalmPad,
  playCelestaNote,
  playKeypadTone,
  playShriek,
  playStingerHit,
  type CalmVoiceHandle,
  type KeypadBeepKind,
} from "./synthVoices";

export type MusicIntent = "calm" | "chase" | "none";
const GESTURE_EVENTS = ["pointerdown", "pointerup", "touchend", "keydown"] as const;
const CALM_PAD_PERIOD_MS = 2800;
/** Two bell notes per chord, an octave above chord tones: [offset s, Hz]. */
const CALM_MOTIF: readonly (readonly (readonly [number, number])[])[] = [
  [[0.7, 659.26], [1.9, 987.77]], // Am9: E5, B5
  [[0.7, 880.0], [1.9, 783.99]], // Fmaj9: A5, G5
  [[0.7, 698.46], [1.9, 1046.5]], // Dm11: F5, C6
  [[0.7, 587.33], [1.9, 783.99]], // Em7: D5, G5
];

const CALM_CHORDS: readonly (readonly number[])[] = [
  [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
  [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
  [146.83, 220.0, 261.63, 329.63, 392.0], // Dm11
  [164.81, 196.0, 246.94, 293.66, 392.0], // Em7
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private calmTimer: number | null = null;
  private calmPadIdx = 0;
  private readonly calmVoices = new Set<CalmVoiceHandle>();
  private musicIntent: MusicIntent = "none";
  private humIntent = false;
  private listening = false;
  private readonly onGesture = (): void => this.unlockFromGesture();
  private chaseLoop: ChaseLoop | null = null;
  private sfxBus: DynamicsCompressorNode | null = null;
  private lastDoorAt = -Infinity;
  private lastScareAt = -Infinity;
  private radioNode: AudioBufferSourceNode | null = null;
  private radioGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;

  constructor() {
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      for (const type of GESTURE_EVENTS) window.addEventListener(type, this.onGesture, { passive: true });
      this.listening = true;
    }
  }

  private detachGestureListeners(): void {
    if (!this.listening || typeof window === "undefined" || typeof window.removeEventListener !== "function") return;
    for (const type of GESTURE_EVENTS) window.removeEventListener(type, this.onGesture);
    this.listening = false;
  }

  unlockFromGesture(): void {
    this.unlocked = true;
    const ctx = this.ensureCtx(); // null while muted
    if (!ctx) return;
    if (ctx.state === "running") this.detachGestureListeners();
    else {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") this.detachGestureListeners();
        })
        .catch(() => {});
    }
    this.applyIntents();
  }

  private applyIntents(): void {
    if (this.muted) return;
    if (this.humIntent) this.startAmbientHum();
    if (this.musicIntent === "calm") this.startCalmTheme();
    else if (this.musicIntent === "chase") this.startChaseBgm();
  }

  getMusicIntent(): MusicIntent {
    return this.musicIntent;
  }

  getHumIntent(): boolean {
    return this.humIntent;
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === "undefined" || this.muted) return null;
    if (!this.unlocked && (!this.ctx || this.ctx.state !== "running")) {
      return null;
    }
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getSfxBus(ctx: AudioContext): DynamicsCompressorNode {
    if (!this.sfxBus) {
      const bus = ctx.createDynamicsCompressor();
      bus.threshold.setValueAtTime(-14, ctx.currentTime);
      bus.knee.setValueAtTime(8, ctx.currentTime);
      bus.ratio.setValueAtTime(6, ctx.currentTime);
      bus.attack.setValueAtTime(0.003, ctx.currentTime);
      bus.release.setValueAtTime(0.2, ctx.currentTime);
      bus.connect(ctx.destination);
      this.sfxBus = bus;
    }
    return this.sfxBus;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (nextMuted) {
      this.haltCalm();
      this.haltHum();
      this.haltChase();
      if (this.radioNode) {
        try {
          this.radioNode.stop();
          this.radioNode.disconnect();
          this.radioGain?.disconnect();
        } catch {
          // ignore
        }
        this.radioNode = null;
        this.radioGain = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    } else if (this.unlocked) {
      this.applyIntents();
    }
  }

  /**
   * 100% original procedural calm midnight theme: overlapping warm pads with
   * sparse celesta notes. Intent is recorded and replayed on the first gesture.
   */
  startCalmTheme(): void {
    this.musicIntent = "calm";
    if (this.muted || typeof window === "undefined" || this.calmTimer !== null) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.schedulePad(ctx);
    this.calmTimer = window.setInterval(() => {
      const c = this.ensureCtx();
      if (c && !this.muted) this.schedulePad(c);
    }, CALM_PAD_PERIOD_MS);
  }

  private schedulePad(ctx: AudioContext): void {
    const now = ctx.currentTime;
    for (const h of this.calmVoices) if (h.end < now) this.calmVoices.delete(h);
    const idx = this.calmPadIdx++;
    const bus = this.getSfxBus(ctx);
    const t0 = now + 0.02;
    this.calmVoices.add(playCalmPad(ctx, bus, t0, CALM_CHORDS[idx % CALM_CHORDS.length]));
    if (idx % 3 !== 2) {
      for (const [off, hz] of CALM_MOTIF[idx % CALM_MOTIF.length]) {
        this.calmVoices.add(playCelestaNote(ctx, bus, t0 + off, hz));
      }
    }
  }

  stopCalmTheme(): void {
    if (this.musicIntent === "calm") this.musicIntent = "none";
    this.haltCalm();
  }

  private haltCalm(): void {
    if (this.calmTimer !== null && typeof window !== "undefined") window.clearInterval(this.calmTimer);
    this.calmTimer = null;
    const at = this.ctx?.currentTime ?? 0;
    for (const h of this.calmVoices) h.release(at);
    this.calmVoices.clear();
  }

  startAmbientHum(): void {
    this.humIntent = true;
    const ctx = this.ensureCtx();
    if (!ctx || this.humOsc) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = 58;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 140;
    gain.gain.value = 0.018;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    this.humOsc = osc;
    this.humGain = gain;
  }

  stopAmbientHum(): void {
    this.humIntent = false;
    this.haltHum();
  }

  private haltHum(): void {
    if (this.humOsc) {
      try {
        this.humOsc.stop();
        this.humOsc.disconnect();
      } catch {
        // ignore
      }
      this.humOsc = null;
    }
    if (this.humGain) {
      this.humGain.disconnect();
      this.humGain = null;
    }
  }

  startChaseBgm(): void {
    this.musicIntent = "chase";
    this.haltCalm();
    if (this.muted || this.chaseLoop?.running) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.chaseLoop = new ChaseLoop(ctx, this.getSfxBus(ctx));
    this.chaseLoop.start();
  }

  stopChaseBgm(): void {
    if (this.musicIntent === "chase") this.musicIntent = "none";
    this.haltChase();
  }

  private haltChase(): void {
    this.chaseLoop?.stop(0.3);
    this.chaseLoop = null;
  }

  stopAll(): void {
    this.musicIntent = "none";
    this.humIntent = false;
    this.haltCalm();
    this.haltHum();
    this.haltChase();
  }

  playKeypadBeep(kind: KeypadBeepKind): void {
    if (this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    playKeypadTone(ctx, this.getSfxBus(ctx), ctx.currentTime + 0.005, kind);
  }

  playDoorOpenClose(): void {
    if (this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastDoorAt < 0.15) return;
    this.lastDoorAt = now;
    playDoorSequence(ctx, this.getSfxBus(ctx), now + 0.01);
  }

  playDoorChime(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 698.46].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.36);
    });
  }

  playClick(pitch = 420): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.06);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playPhonePing(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1046, now);
    osc.frequency.setValueAtTime(1318, now + 0.08);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playPowerCut(): void {
    this.stopCalmTheme();
    this.stopAmbientHum();
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.65);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.72);
  }

  playCrashThud(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.28);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playHeartbeat(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.18].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(62, now + offset);
      osc.frequency.exponentialRampToValueAtTime(32, now + offset + 0.14);
      gain.gain.setValueAtTime(0.22, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.17);
    });
  }

  playFootstep(crouching: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(crouching ? 75 : 110, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.05);
    gain.gain.setValueAtTime(crouching ? 0.025 : 0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playSiren(): void {
    this.stopChaseBgm();
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.linearRampToValueAtTime(840, now + 0.45);
    osc.frequency.linearRampToValueAtTime(520, now + 0.9);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  playJumpscare(kind: "stinger" | "knock" | "creak" | "shriek"): void {
    if (this.muted) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastScareAt < 0.2) return;
    this.lastScareAt = now;
    const bus = this.getSfxBus(ctx);
    const t0 = now + 0.01;
    switch (kind) {
      case "stinger":
        playStingerHit(ctx, bus, t0);
        break;
      case "knock":
        playKnockTriplet(ctx, bus, t0);
        break;
      case "creak":
        playCreakScare(ctx, bus, t0);
        break;
      case "shriek":
        playShriek(ctx, bus, t0);
        playStingerHit(ctx, bus, t0, { low: true });
        break;
    }
  }

  toggleRadioStatic(): boolean {
    if (this.radioNode) {
      try {
        this.radioNode.stop();
        this.radioNode.disconnect();
        this.radioGain?.disconnect();
      } catch {
        // ignore
      }
      this.radioNode = null;
      this.radioGain = null;
      return false;
    }
    const ctx = this.ensureCtx();
    if (!ctx) return false;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.35 + Math.sin(i * 0.015) * 0.12;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 950;
    const gain = ctx.createGain();
    gain.gain.value = 0.045;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    this.radioNode = src;
    this.radioGain = gain;
    return true;
  }

  playCoffeePour(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.linearRampToValueAtTime(640, now + 0.35);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }
}

export const soundEngine = new SoundEngine();
