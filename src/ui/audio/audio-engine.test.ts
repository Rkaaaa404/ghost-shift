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

describe('klaxon volume (night-atmosphere 7.4)', () => {
  it('ramps to exactly AUDIO_VOLUME with no level', () => {
    const { ctx, log } = makeContext();
    const engine = createAudioEngine(() => ctx);
    engine.setEnabled(true);
    engine.klaxon();
    expect(Math.max(...log.gains)).toBeCloseTo(AUDIO_VOLUME);
  });

  it('ramps to twice AUDIO_VOLUME at level 3', () => {
    const { ctx, log } = makeContext();
    const engine = createAudioEngine(() => ctx);
    engine.setEnabled(true);
    engine.klaxon(3);
    expect(Math.max(...log.gains)).toBeCloseTo(2 * AUDIO_VOLUME);
  });

  it('rises with the level and never passes twice AUDIO_VOLUME', () => {
    const peaks = ([0, 1, 2, 3] as const).map((level) => {
      const { ctx, log } = makeContext();
      const engine = createAudioEngine(() => ctx);
      engine.setEnabled(true);
      engine.klaxon(level);
      return Math.max(...log.gains);
    });
    for (let i = 1; i < peaks.length; i += 1) {
      expect(peaks[i]).toBeGreaterThan(peaks[i - 1] ?? 0);
    }
    for (const peak of peaks) expect(peak).toBeLessThanOrEqual(2 * AUDIO_VOLUME + 1e-9);
  });

  it('plays nothing at any level while sound is off', () => {
    const { ctx, log } = makeContext();
    const engine = createAudioEngine(() => ctx);
    engine.setEnabled(true);
    engine.setEnabled(false);
    engine.klaxon(3);
    expect(log.oscillators).toBe(0);
  });
});

describe('tape loop (Should 30.2)', () => {
  function tapeContext() {
    const log = { started: 0, stopped: 0, contexts: 0, peak: 0 };
    const factory = (): AudioContextLike => {
      log.contexts += 1;
      return {
        currentTime: 0,
        destination: {},
        createOscillator() {
          return {
            type: '',
            frequency: { setValueAtTime: () => undefined },
            connect: () => undefined,
            start: () => {
              log.started += 1;
            },
            stop: () => {
              log.stopped += 1;
            },
          };
        },
        createGain() {
          return {
            gain: {
              setValueAtTime: (v: number) => {
                log.peak = Math.max(log.peak, v);
              },
              linearRampToValueAtTime: () => undefined,
            },
            connect: () => undefined,
          };
        },
      };
    };
    return { log, engine: createAudioEngine(factory) };
  }

  it('makes no sound before a gesture or while muted, and no context either', () => {
    const { log, engine } = tapeContext();
    engine.tape(true);
    expect(log.started).toBe(0);
    expect(log.contexts).toBe(0);
  });

  it('makes no sound after the engine was muted again', () => {
    const { log, engine } = tapeContext();
    engine.setEnabled(true);
    engine.setEnabled(false);
    engine.tape(true);
    expect(log.started).toBe(0);
  });

  it('starts once when playing with sound on, stops on pause or mute, and resumes', () => {
    const { log, engine } = tapeContext();
    engine.setEnabled(true);
    engine.tape(true);
    engine.tape(true);
    expect(log.started).toBe(1);
    engine.tape(false);
    expect(log.stopped).toBe(1);
    engine.tape(false);
    expect(log.stopped).toBe(1);
    engine.tape(true);
    expect(log.started).toBe(2);
    engine.setEnabled(false);
    expect(log.stopped).toBe(2);
    // Unmuting while the tape still plays brings the loop back.
    engine.setEnabled(true);
    expect(log.started).toBe(3);
  });

  it('is quieter than the cue volume', () => {
    const { log, engine } = tapeContext();
    engine.setEnabled(true);
    engine.tape(true);
    expect(log.peak).toBeGreaterThan(0);
    expect(log.peak).toBeLessThan(AUDIO_VOLUME);
  });

  it('does not throw without Web Audio or when the graph fails', () => {
    const none = createAudioEngine(null);
    none.setEnabled(true);
    expect(() => none.tape(true)).not.toThrow();
    const { ctx } = makeContext();
    const broken = createAudioEngine(() => ({
      ...ctx,
      createOscillator: () => {
        throw new Error('no oscillator');
      },
    }));
    broken.setEnabled(true);
    expect(() => broken.tape(true)).not.toThrow();
    expect(() => broken.tape(false)).not.toThrow();
  });
});
