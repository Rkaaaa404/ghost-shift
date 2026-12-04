import type { Narration } from '../../engine';
import type { Witness } from '../../sim';

/** The slice of `speechSynthesis` the speech code uses, so tests can stub it. */
export interface SpeechLike {
  speak(utterance: UtteranceLike): void;
  cancel(): void;
}

export interface UtteranceLike {
  text: string;
  pitch: number;
  rate: number;
  volume: number;
  lang: string;
}

export interface SpeechDeps {
  /** Null where the browser has no speech synthesis. */
  synth: SpeechLike | null;
  makeUtterance(text: string): UtteranceLike;
}

/** A reply as the room stores it: a testimony, a silence or a missing answer. */
export type TestimonyBodyLike = Narration | { kind: 'no-answer' };

/** One pitch per witness, ported from `dead-hour` so each voice sounds apart. */
export const WITNESS_PITCH: Record<Witness, number> = {
  belt: 0.78,
  drive: 0.65,
  stator: 0.62,
  bearing: 0.72,
  logbook: 0.96,
  'day-shift': 0.9,
  'night-watch': 0.82,
};

const RATE = 0.96;
const VOLUME = 0.72;
const LANG = 'en-US';

/** The browser's speech, or a null synth where `speechSynthesis` is missing. */
export function browserSpeechDeps(): SpeechDeps {
  const g = globalThis as {
    speechSynthesis?: SpeechLike;
    SpeechSynthesisUtterance?: new (text: string) => UtteranceLike;
  };
  return {
    synth: g.speechSynthesis ?? null,
    makeUtterance(text) {
      const Utterance = g.SpeechSynthesisUtterance;
      if (Utterance === undefined) return { text, pitch: 1, rate: RATE, volume: VOLUME, lang: LANG };
      const utterance = new Utterance(text);
      utterance.pitch = 1;
      utterance.rate = RATE;
      utterance.volume = VOLUME;
      utterance.lang = LANG;
      return utterance;
    },
  };
}

/** Cancels any speech in progress. Never throws. */
export function stopWitnessSpeech(deps: SpeechDeps): void {
  try {
    deps.synth?.cancel();
  } catch {
    // Speech is decoration: a blocked synth never reaches the player.
  }
}

/**
 * Speaks a testimony's claim texts in the witness's pitch. Silence and
 * missing answers speak nothing. Cancels the previous speech first. Never throws.
 */
export function speakWitnessNarration(
  deps: SpeechDeps,
  witness: Witness,
  body: TestimonyBodyLike,
): void {
  if (body.kind !== 'testimony') return;
  try {
    const synth = deps.synth;
    if (synth === null) return;
    const text = body.claims.map((claim) => claim.text).join(' ');
    if (text.trim() === '') return;
    synth.cancel();
    const utterance = deps.makeUtterance(text);
    utterance.pitch = WITNESS_PITCH[witness];
    synth.speak(utterance);
  } catch {
    // Speech is decoration: a blocked synth never reaches the player.
  }
}
