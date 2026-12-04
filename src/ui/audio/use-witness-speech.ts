import { useCallback, useContext, useEffect, useRef } from 'react';
import type { Witness } from '../../sim';
import { ShellContext } from '../components/ShellControls';
import {
  browserSpeechDeps,
  speakWitnessNarration,
  stopWitnessSpeech,
  type SpeechDeps,
  type TestimonyBodyLike,
} from './witness-speech';

export interface WitnessSpeech {
  /** Speaks a reply asked at `askedAt`, unless sound is off or the reply is in the future. */
  speak(witness: Witness, body: TestimonyBodyLike, askedAt: number): void;
  /** Cancels the speech in progress. */
  stop(): void;
}

/**
 * Speaks witness replies while sound is on (Requirements 5.3 to 5.6). Speech
 * stops when sound turns off, when a question is pending, when the Cursor
 * moves before the spoken reply was asked, and on unmount.
 */
export function useWitnessSpeech({
  cursor,
  pending,
  deps,
}: {
  cursor: number;
  pending: unknown;
  deps?: SpeechDeps;
}): WitnessSpeech {
  const { soundOn } = useContext(ShellContext);
  const speechDeps = deps ?? browserSpeechDeps();
  const depsRef = useRef(speechDeps);
  depsRef.current = speechDeps;
  const spokenAt = useRef<number | null>(null);

  const stop = useCallback(() => {
    spokenAt.current = null;
    stopWitnessSpeech(depsRef.current);
  }, []);

  const speak = useCallback(
    (witness: Witness, body: TestimonyBodyLike, askedAt: number) => {
      if (!soundOn || askedAt > cursor) return;
      spokenAt.current = askedAt;
      speakWitnessNarration(depsRef.current, witness, body);
    },
    [soundOn, cursor],
  );

  const hasPending = pending !== null && pending !== undefined;
  useEffect(() => {
    if (!soundOn || hasPending) stop();
  }, [soundOn, hasPending, stop]);

  useEffect(() => {
    const askedAt = spokenAt.current;
    if (askedAt !== null && cursor < askedAt) stop();
  }, [cursor, stop]);

  useEffect(() => () => stop(), [stop]);

  return { speak, stop };
}
