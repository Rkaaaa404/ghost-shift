/**
 * Audio Engine combining the user's real uploaded MP3 tracks:
 * - /audio/jumpscare.mp3 (sudden horror jumpscare stinger)
 * - /audio/door_sfx.mp3 (door creak / open / close / lock)
 * - /audio/chase_bgm.mp3 (blackout pursuit & bad-ending chase soundtrack)
 * plus subtle Web Audio synthesized cues (hum, footsteps, phone ping, siren).
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private chaseAudio: HTMLAudioElement | null = null;
  private doorAudio: HTMLAudioElement | null = null;
  private jumpscareAudio: HTMLAudioElement | null = null;

  private ensureCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  startAmbientHum(): void {
    const ctx = this.ensureCtx();
    if (!ctx || this.humOsc) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = 58;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 140;
    gain.gain.value = 0.022;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    this.humOsc = osc;
    this.humGain = gain;
  }

  stopAmbientHum(): void {
    if (this.humOsc) {
      this.humOsc.stop();
      this.humOsc.disconnect();
      this.humOsc = null;
    }
    if (this.humGain) {
      this.humGain.disconnect();
      this.humGain = null;
    }
  }

  startChaseBgm(): void {
    if (typeof Audio === "undefined") return;
    if (!this.chaseAudio) {
      this.chaseAudio = new Audio("/audio/chase_bgm.mp3");
      this.chaseAudio.loop = true;
      this.chaseAudio.volume = 0.55;
    }
    if (this.chaseAudio.paused) {
      void this.chaseAudio.play().catch(() => {});
    }
  }

  stopChaseBgm(): void {
    if (this.chaseAudio) {
      this.chaseAudio.pause();
      this.chaseAudio.currentTime = 0;
    }
  }

  playDoorOpenClose(): void {
    if (typeof Audio === "undefined") return;
    if (!this.doorAudio) {
      this.doorAudio = new Audio("/audio/door_sfx.mp3");
      this.doorAudio.volume = 0.72;
    }
    this.doorAudio.currentTime = 0;
    void this.doorAudio.play().catch(() => {});
    // Trim cleanly after 3.2s so door action stays snappy
    setTimeout(() => {
      if (this.doorAudio && !this.doorAudio.paused) {
        this.doorAudio.pause();
      }
    }, 3200);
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
    gain.gain.setValueAtTime(0.08, now);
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
    if (kind === "creak") {
      this.playDoorOpenClose();
    }
    if (typeof Audio !== "undefined") {
      if (!this.jumpscareAudio) {
        this.jumpscareAudio = new Audio("/audio/jumpscare.mp3");
        this.jumpscareAudio.volume = 0.85;
      }
      this.jumpscareAudio.currentTime = 0;
      void this.jumpscareAudio.play().catch(() => {});
      return;
    }

    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [65, 311, 440].forEach((f) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.76);
    });
  }
}

export const soundEngine = new SoundEngine();
