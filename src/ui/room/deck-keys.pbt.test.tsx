import { screen } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { UiState } from '../state/state';
import { caseDataFor, readyState } from '../test-support/arbitraries';
import { renderWithReducer } from '../test-support/render';
import { manualTicker } from '../test-support/ticker';
import { ReplayDeck } from './ReplayDeck';

/**
 * P-S4: a Deck_Shortcut sent to the Track and the same key sent to the Play
 * button leave the same state. The deck routes both through `deckKeyAction`,
 * and the Track's own keys (arrows, Home, End, [, Space, K) reach the same
 * reducer actions. Sequences come from the table of Requirement 6.2.
 */

const data = caseDataFor();
/** The Known_End the sequences start under, so J always moves the Cursor back up to it. */
const KNOWN_END = 660;

type KeyToken =
  | 'ArrowLeft'
  | 'ArrowRight'
  | 'ShiftArrowLeft'
  | 'ShiftArrowRight'
  | 'PageUp'
  | 'PageDown'
  | 'Home'
  | 'End'
  | 'BracketLeft'
  | 'J'
  | 'A'
  | 'K'
  | 'Space';

/** How user-event types each token. */
const TYPED: Record<KeyToken, string> = {
  ArrowLeft: '{ArrowLeft}',
  ArrowRight: '{ArrowRight}',
  ShiftArrowLeft: '{Shift>}{ArrowLeft}{/Shift}',
  ShiftArrowRight: '{Shift>}{ArrowRight}{/Shift}',
  PageUp: '{PageUp}',
  PageDown: '{PageDown}',
  Home: '{Home}',
  End: '{End}',
  BracketLeft: '{[}',
  J: 'J',
  A: 'A',
  K: 'K',
  Space: ' ',
};

const STEP_KEYS = [
  'ArrowLeft',
  'ArrowRight',
  'ShiftArrowLeft',
  'ShiftArrowRight',
  'PageUp',
  'PageDown',
] as const satisfies readonly KeyToken[];
const BACK_KEYS = [
  'ArrowLeft',
  'ShiftArrowLeft',
  'PageDown',
] as const satisfies readonly KeyToken[];
/** Every key except End. End disables the Play button at 900, so it may only close a sequence. */
const NOT_END = [
  ...STEP_KEYS,
  'Home',
  'BracketLeft',
  'J',
  'A',
  'K',
  'Space',
] as const satisfies readonly KeyToken[];

interface Snap {
  cursor: number;
  status: string;
  speed: number;
  stop: boolean;
  known: number;
  polite: string | null;
}

interface Run {
  kind: 'step' | 'jump' | 'a' | 'any';
  start: number;
  keys: readonly KeyToken[];
}

/** Keys that move the Cursor, from a start the Known_End is above. */
const stepRun: fc.Arbitrary<Run> = fc.record({
  kind: fc.constant('step' as const),
  start: fc.integer({ min: 0, max: 300 }),
  keys: fc.array(fc.constantFrom(...STEP_KEYS), { minLength: 1, maxLength: 6 }),
});

/** Backward steps, then J: the jump moves the Cursor up to Known_End. */
const jumpRun: fc.Arbitrary<Run> = fc
  .record({
    start: fc.integer({ min: 0, max: 300 }),
    back: fc.array(fc.constantFrom(...BACK_KEYS), { maxLength: 3 }),
  })
  .map(({ start, back }) => ({
    kind: 'jump' as const,
    start,
    keys: [...back, 'J' as const],
  }));

/** Any table key except End and A, for the keys around a single A. */
const NOT_END_OR_A = NOT_END.filter((k) => k !== 'A');

/** Any keys with one A somewhere in them. */
const aRun: fc.Arbitrary<Run> = fc
  .record({
    start: fc.integer({ min: 0, max: 300 }),
    before: fc.array(fc.constantFrom(...NOT_END_OR_A), { maxLength: 3 }),
    after: fc.array(fc.constantFrom(...NOT_END_OR_A), { maxLength: 3 }),
  })
  .map(({ start, before, after }) => ({
    kind: 'a' as const,
    start,
    keys: [...before, 'A' as const, ...after],
  }));

/** Any table key, with End allowed only at the end. */
const anyRun: fc.Arbitrary<Run> = fc
  .record({
    start: fc.integer({ min: 0, max: 300 }),
    keys: fc.array(fc.constantFrom(...NOT_END), { maxLength: 8 }),
    end: fc.boolean(),
  })
  .map(({ start, keys, end }) => ({
    kind: 'any' as const,
    start,
    keys: end ? [...keys, 'End' as const] : keys,
  }));

const runArb: fc.Arbitrary<Run> = fc.oneof(
  { weight: 3, arbitrary: stepRun },
  { weight: 2, arbitrary: jumpRun },
  { weight: 2, arbitrary: aRun },
  { weight: 2, arbitrary: anyRun },
);

/** Renders the deck over the real reducer, sends the keys, and reads the state back. */
async function drive(
  start: number,
  keys: readonly KeyToken[],
  target: 'track' | 'play',
): Promise<Snap> {
  const ticker = manualTicker().ticker;
  const { user, unmount } = renderWithReducer(
    (s: UiState) => (
      <>
        <ReplayDeck
          cursor={s.cursor}
          playback={s.playback}
          index={data.index}
          ticker={ticker}
        />
        <output data-testid="snap">
          {JSON.stringify({
            cursor: s.cursor,
            status: s.playback.status,
            speed: s.playback.speed,
            stop: s.playback.stopAtAlarms,
            known: s.maxVisited,
            polite: s.announce.polite?.text ?? null,
          })}
        </output>
      </>
    ),
    {
      state: readyState(data, { cursor: start, maxVisited: KNOWN_END }),
      data,
    },
  );
  try {
    const el =
      target === 'track'
        ? screen.getByRole('slider')
        : screen.getByRole('button', { name: /^(Play|Pause)$/ });
    el.focus();
    const typed = keys.map((k) => TYPED[k]).join('');
    if (typed !== '') await user.keyboard(typed);
    const text = screen.getByTestId('snap').textContent ?? '';
    return JSON.parse(text) as Snap;
  } finally {
    unmount();
  }
}

describe('P-S4: deck shortcuts match the Track and the Play button', () => {
  it('leaves the same state whether a key is sent to the Track or to Play', async () => {
    const guards = {
      step: 0,
      stepMoved: 0,
      jump: 0,
      jumpMoved: 0,
      a: 0,
      aToggled: 0,
    };
    await fc.assert(
      fc.asyncProperty(runArb, async (run) => {
        const onTrack = await drive(run.start, run.keys, 'track');
        const onPlay = await drive(run.start, run.keys, 'play');
        expect(onPlay).toEqual(onTrack);

        if (run.kind === 'step') {
          guards.step += 1;
          if (onTrack.cursor !== run.start) guards.stepMoved += 1;
        }
        if (run.kind === 'jump') {
          guards.jump += 1;
          if (onTrack.cursor === KNOWN_END && run.start < KNOWN_END) {
            guards.jumpMoved += 1;
          }
        }
        if (run.kind === 'a') {
          guards.a += 1;
          if (onTrack.stop) guards.aToggled += 1;
        }
      }),
      { numRuns: 100, endOnFailure: true },
    );
    // Vacuity guards: each weighted arbitrary reaches the branch it is for.
    expect(guards.stepMoved).toBeGreaterThan(15);
    expect(guards.jumpMoved).toBeGreaterThan(10);
    expect(guards.aToggled).toBeGreaterThan(10);
  }, 180_000);
});
