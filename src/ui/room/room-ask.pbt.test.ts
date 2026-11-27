import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { WITNESSES } from '../../engine';
import type { Witness } from '../../sim';
import type { Action } from '../state/actions';
import { reducer } from '../state/reducer';
import type { UiState } from '../state/state';
import { OBSERVE, caseDataFor, readyState } from '../test-support/arbitraries';
import { roomAskDecision } from './room-ask';
import type { RoomAskDecision } from './room-ask';

/**
 * P15: no repeated room question (2.2, R2, D24). The handlers of the
 * Room_Witness_Control, a Hotspot and a Machine_Card all do the same thing:
 * decide with `roomAskDecision`, dispatch `roomWitnessActivated`, and send a
 * Question only for `send`. The narrator is synchronous: a reply arrives
 * either at once or on a later `deliver` step.
 */

const data = caseDataFor();
const NUM_RUNS = 200;

type RoomStep =
  | {
      kind: 'room';
      pick: number;
      via: 'hotspot' | 'card';
      reply: 'now' | 'later';
    }
  | { kind: 'cursor'; t: number }
  | { kind: 'move'; delta: number }
  | { kind: 'deliver' };

/** Branch of a generated run, so each decision is reached by its own arbitrary. */
type Branch = 'send' | 'reuse-exchange' | 'reuse-pending';

// Few Cursor values and two witnesses, so repeats are common in the suffix.
const cursorArb = fc.constantFrom(500, 600, 660, 661);
const roomStep = (
  pick: number,
  reply: 'now' | 'later',
  via: 'hotspot' | 'card' = 'hotspot',
): RoomStep => ({ kind: 'room', pick, via, reply });

const suffixArb: fc.Arbitrary<RoomStep[]> = fc.array(
  fc.oneof(
    {
      weight: 5,
      arbitrary: fc
        .record({
          kind: fc.constant('room' as const),
          pick: fc.integer({ min: 0, max: 1 }),
          via: fc.constantFrom<'hotspot' | 'card'>('hotspot', 'card'),
          reply: fc.constantFrom<'now' | 'later'>('now', 'later'),
        })
        .map((r): RoomStep => r),
    },
    {
      weight: 2,
      arbitrary: cursorArb.map((t): RoomStep => ({ kind: 'cursor', t })),
    },
    {
      weight: 1,
      arbitrary: fc
        .constantFrom(-1, 1, 10)
        .map((delta): RoomStep => ({ kind: 'move', delta })),
    },
    { weight: 2, arbitrary: fc.constant<RoomStep>({ kind: 'deliver' }) },
  ),
  { maxLength: 12 },
);

const runArb = fc.oneof(
  {
    // A first ask with nothing kept: send.
    weight: 2,
    arbitrary: fc
      .tuple(
        cursorArb,
        fc.integer({ min: 0, max: 1 }),
        fc.constantFrom<'now' | 'later'>('now', 'later'),
        suffixArb,
      )
      .map(([t, w, reply, suffix]) => ({
        branch: 'send' as Branch,
        steps: [{ kind: 'cursor', t }, roomStep(w, reply), ...suffix],
      })),
  },
  {
    // An answered question asked for again at the same Cursor: reuse-exchange.
    weight: 3,
    arbitrary: fc
      .tuple(
        cursorArb,
        fc.integer({ min: 0, max: 1 }),
        fc.constantFrom<'hotspot' | 'card'>('hotspot', 'card'),
        suffixArb,
      )
      .map(([t, w, via, suffix]) => ({
        branch: 'reuse-exchange' as Branch,
        steps: [
          { kind: 'cursor', t },
          roomStep(w, 'now'),
          roomStep(w, 'now', via),
          ...suffix,
        ],
      })),
  },
  {
    // A repeat while the first answer is still on its way: reuse-pending.
    weight: 3,
    arbitrary: fc
      .tuple(
        cursorArb,
        fc.integer({ min: 0, max: 1 }),
        fc.constantFrom<'hotspot' | 'card'>('hotspot', 'card'),
        suffixArb,
      )
      .map(([t, w, via, suffix]) => ({
        branch: 'reuse-pending' as Branch,
        steps: [
          { kind: 'cursor', t },
          roomStep(w, 'later'),
          roomStep(w, 'later', via),
          ...suffix,
        ],
      })),
  },
) as fc.Arbitrary<{ branch: Branch; steps: RoomStep[] }>;

const isObserve = (q: { kind: string; intent?: string }): boolean =>
  q.kind === 'intent' && q.intent === 'observe';

/** True while an exchange or a pending observe Question for the pair is kept. */
function kept(state: UiState, witness: Witness, cursor: number): boolean {
  const p = state.pending;
  if (
    p !== null &&
    p.witness === witness &&
    p.cursor === cursor &&
    isObserve(p.question)
  ) {
    return true;
  }
  return state.testimony.some(
    (r) =>
      r.witness === witness && r.cursor === cursor && isObserve(r.question),
  );
}

interface Observation {
  decisions: RoomAskDecision[];
}

/** Runs one generated sequence through the real reducer, checking P15 at every step. */
function run(steps: readonly RoomStep[]): Observation {
  let state = readyState(data);
  let seq = 0;
  const decisions: RoomAskDecision[] = [];
  /** Observe Questions sent for each pair while it has stayed kept. */
  const sentWhileKept = new Map<string, number>();
  const apply = (action: Action): UiState => {
    state = reducer(state, action);
    return state;
  };
  const checkInvariants = (): void => {
    // revealSeq, when set, names a kept record asked at the Cursor.
    const reveal = state.witnessPanel.revealSeq;
    if (reveal !== null) {
      const record = state.testimony.find((r) => r.seq === reveal);
      expect(record, 'revealSeq names a kept record').toBeDefined();
      expect(record?.cursor).toBe(state.cursor);
    }
    for (const key of [...sentWhileKept.keys()]) {
      const [w, c] = key.split('@');
      if (!kept(state, w as Witness, Number(c))) sentWhileKept.delete(key);
    }
    // At most one observe record per (witness, cursor).
    const seen = new Set<string>();
    for (const r of state.testimony) {
      if (!isObserve(r.question)) continue;
      const key = `${r.witness}@${r.cursor}`;
      expect(seen.has(key), `second kept exchange for ${key}`).toBe(false);
      seen.add(key);
    }
  };

  for (const step of steps) {
    if (step.kind === 'cursor') apply({ type: 'cursorSet', t: step.t });
    else if (step.kind === 'move') {
      apply({ type: 'cursorStepped', delta: step.delta });
    } else if (step.kind === 'deliver') {
      const pending = state.pending;
      if (pending !== null) {
        apply({
          type: 'narrationReceived',
          seq: pending.seq,
          body: {
            kind: 'silent',
            witness: pending.witness,
            cursor: pending.cursor,
          },
          live: 'skipped',
        });
      }
    } else {
      const witness = WITNESSES[step.pick % WITNESSES.length] as Witness;
      const before = state;
      const decision = roomAskDecision(before, witness);
      decisions.push(decision);
      apply({ type: 'roomWitnessActivated', witness, reuse: decision });
      if (decision !== 'send') {
        // A reuse leaves the log and the pending question untouched.
        expect(state.testimony).toBe(before.testimony);
        expect(state.pending).toBe(before.pending);
      } else {
        seq += 1;
        const key = `${witness}@${state.cursor}`;
        const n = (sentWhileKept.get(key) ?? 0) + 1;
        sentWhileKept.set(key, n);
        expect(n, `observe Questions sent for ${key} while kept`).toBe(1);
        apply({
          type: 'questionSent',
          seq,
          witness,
          cursor: state.cursor,
          question: OBSERVE,
        });
        if (step.reply === 'now') {
          apply({
            type: 'narrationReceived',
            seq,
            body: { kind: 'silent', witness, cursor: state.cursor },
            live: 'skipped',
          });
        }
      }
    }
    checkInvariants();
  }
  return { decisions };
}

describe('P15: no repeated room question', () => {
  it('sends at most one observe Question per kept pair, and reuse changes nothing', () => {
    const reached: Record<Branch, number> = {
      send: 0,
      'reuse-exchange': 0,
      'reuse-pending': 0,
    };
    const runs: Record<Branch, number> = {
      send: 0,
      'reuse-exchange': 0,
      'reuse-pending': 0,
    };
    fc.assert(
      fc.property(runArb, ({ branch, steps }) => {
        const { decisions } = run(steps);
        runs[branch] += 1;
        // The branch's own arbitrary reaches its decision (at the first room
        // ask for `send`, at the second for the two reuses).
        const expected = branch === 'send' ? decisions[0] : decisions[1];
        expect(expected).toBe(branch);
        reached[branch] += 1;
      }),
      { numRuns: NUM_RUNS },
    );
    // Vacuity guards: each branch has a fixed share of the runs and reached its decision.
    for (const branch of ['send', 'reuse-exchange', 'reuse-pending'] as const) {
      expect(runs[branch], `${branch} runs`).toBeGreaterThan(10);
      expect(reached[branch], `${branch} reached`).toBe(runs[branch]);
    }
  }, 60_000);

  it('a stale decision is never trusted (the reducer recomputes it)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 6 }),
        fc.constantFrom<RoomAskDecision>(
          'send',
          'reuse-exchange',
          'reuse-pending',
        ),
        (pick, claimed) => {
          const witness = WITNESSES[pick] as Witness;
          const s = readyState(data);
          const next = reducer(s, {
            type: 'roomWitnessActivated',
            witness,
            reuse: claimed,
          });
          // Nothing is kept in a fresh state, so no claim can point at a record.
          expect(next.witnessPanel.revealSeq).toBeNull();
          if (claimed !== 'send') expect(next.announce.polite).toBeNull();
        },
      ),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);
});
