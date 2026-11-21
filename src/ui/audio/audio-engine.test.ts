import { describe, expect, it } from 'vitest';
import { AUDIO_VOLUME, createAudioEngine } from './audio-engine';
import type { AudioContextLike } from './audio-engine';

function makeContext() {
  const log = { oscillators: 0, gains: [] as number[], starts: 0 };
  const ctx: AudioContextLike = {
    currentTime: 1,
    destination: {},
    createOscillator() {
      log.oscillators += 1;
      return {
        type: '',
        frequency: { setValueAtTime: () => undefined },
        connect: () => undefined,
        start: () => {
          log.starts += 1;
        },
        stop: () => undefined,
      };
    },
    createGain() {
      return {
        gain: {
          setValueAtTime: (v: number) => void log.gains.push(v),
          linearRampToValueAtTime: (v: number) => void log.gains.push(v),
        },
        connect: () => undefined,
      };
    },
  };
  return { ctx, log };
}

describe('createAudioEngine (Should 23.1)', () => {
  it('does not create a context until it is enabled', () => {
    let made = 0;
    const engine = createAudioEngine(() => {
      made += 1;
      return makeContext().ctx;
    });
    engine.klaxon();
    engine.cue();
    expect(made).toBe(0);
    expect(engine.enabled).toBe(false);
    expect(engine.available).toBe(true);
    engine.setEnabled(true);
    expect(made).toBe(1);
    engine.setEnabled(false);
    engine.setEnabled(true);
    expect(made).toBe(1);
  });

  it('plays nothing while disabled, and never above the low volume', () => {
    const { ctx, log } = makeContext();
    const engine = createAudioEngine(() => ctx);
    engine.setEnabled(true);
    engine.klaxon();
    const klaxonTones = log.oscillators;
    expect(klaxonTones).toBeGreaterThan(1);
    engine.cue();
    expect(log.oscillators).toBe(klaxonTones + 1);
    expect(Math.max(...log.gains)).toBeCloseTo(AUDIO_VOLUME);
    engine.setEnabled(false);
    engine.klaxon();
    engine.cue();
    expect(log.oscillators).toBe(klaxonTones + 1);
  });

  it('stays unavailable and silent without a factory or when the factory throws', () => {
    const none = createAudioEngine(null);
    none.setEnabled(true);
    expect(none.available).toBe(false);
    expect(none.enabled).toBe(false);
    none.klaxon();
    const broken = createAudioEngine(() => {
      throw new Error('blocked');
    });
    broken.setEnabled(true);
    expect(broken.enabled).toBe(false);
    expect(() => broken.cue()).not.toThrow();
  });

  it('swallows an error from the audio graph', () => {
    const { ctx } = makeContext();
    const engine = createAudioEngine(() => ({
      ...ctx,
      createOscillator: () => {
        throw new Error('no oscillator');
      },
    }));
    engine.setEnabled(true);
    expect(() => engine.klaxon()).not.toThrow();
  });
});
