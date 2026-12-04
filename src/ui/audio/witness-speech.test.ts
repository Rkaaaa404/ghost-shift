import { describe, expect, it, vi } from 'vitest';
import type { Narration } from '../../engine';
import type { Witness } from '../../sim';
import {
  WITNESS_PITCH,
  speakWitnessNarration,
  stopWitnessSpeech,
  type SpeechDeps,
  type SpeechLike,
  type TestimonyBodyLike,
  type UtteranceLike,
} from './witness-speech';

const WITNESSES: Witness[] = [
  'belt',
  'drive',
  'stator',
  'bearing',
  'logbook',
  'day-shift',
  'night-watch',
];

function fakeSynth() {
  const spoken: UtteranceLike[] = [];
  const cancel = vi.fn();
  const synth: SpeechLike = {
    speak: (u) => spoken.push(u),
    cancel,
  };
  return { synth, spoken, cancel };
}

function depsWith(synth: SpeechLike | null): SpeechDeps {
  return {
    synth,
    makeUtterance: (text) => ({
      text,
      pitch: 1,
      rate: 1,
      volume: 1,
      lang: 'en-US',
    }),
  };
}

function testimony(texts: string[], ids: string[] = []): Narration {
  return {
    kind: 'testimony',
    witness: 'belt',
    cursor: 400,
    claims: texts.map((text) => ({ text, evidence_ids: ids })) as never,
    unsupported: false,
    source: 'template',
  };
}

describe('speakWitnessNarration', () => {
  it('speaks the claims joined by a space, in the pitch of the witness', () => {
    const { synth, spoken } = fakeSynth();
    speakWitnessNarration(
      depsWith(synth),
      'drive',
      testimony(['At 1200 I turned.', 'Then 420.']),
    );
    expect(spoken).toHaveLength(1);
    expect(spoken[0]?.text).toBe('At 1200 I turned. Then 420.');
    expect(spoken[0]?.pitch).toBe(WITNESS_PITCH.drive);
  });

  it('never speaks an evidence ID, even when the claims cite one', () => {
    const { synth, spoken } = fakeSynth();
    speakWitnessNarration(
      depsWith(synth),
      'belt',
      testimony(['I was steady.'], ['EV-SPD-015610']),
    );
    expect(spoken[0]?.text).not.toContain('EV-');
  });

  it('speaks nothing for a silent reply or a missing answer', () => {
    const { synth, spoken } = fakeSynth();
    const silent: TestimonyBodyLike = { kind: 'silent', witness: 'belt', cursor: 1 };
    speakWitnessNarration(depsWith(synth), 'belt', silent);
    speakWitnessNarration(depsWith(synth), 'belt', { kind: 'no-answer' });
    expect(spoken).toHaveLength(0);
  });

  it('cancels the previous speech before it speaks', () => {
    const order: string[] = [];
    const synth: SpeechLike = {
      speak: () => order.push('speak'),
      cancel: () => order.push('cancel'),
    };
    speakWitnessNarration(depsWith(synth), 'belt', testimony(['One.']));
    expect(order).toEqual(['cancel', 'speak']);
  });

  it('is silent with no synth and never throws from a throwing synth', () => {
    expect(() =>
      speakWitnessNarration(depsWith(null), 'belt', testimony(['x'])),
    ).not.toThrow();
    const throwing: SpeechLike = {
      speak: () => {
        throw new Error('blocked');
      },
      cancel: () => {
        throw new Error('blocked');
      },
    };
    expect(() =>
      speakWitnessNarration(depsWith(throwing), 'belt', testimony(['x'])),
    ).not.toThrow();
  });

  it('gives every witness a pitch within 0 to 2, with at least two values', () => {
    const pitches = WITNESSES.map((w) => WITNESS_PITCH[w]);
    expect(Object.keys(WITNESS_PITCH).sort()).toEqual([...WITNESSES].sort());
    for (const p of pitches) {
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(2);
    }
    expect(new Set(pitches).size).toBeGreaterThanOrEqual(2);
  });
});

describe('stopWitnessSpeech', () => {
  it('cancels the speech', () => {
    const { synth, cancel } = fakeSynth();
    stopWitnessSpeech(depsWith(synth));
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('is a silent no-op with no synth or a throwing synth', () => {
    expect(() => stopWitnessSpeech(depsWith(null))).not.toThrow();
    const throwing: SpeechLike = {
      speak: () => undefined,
      cancel: () => {
        throw new Error('blocked');
      },
    };
    expect(() => stopWitnessSpeech(depsWith(throwing))).not.toThrow();
  });
});
