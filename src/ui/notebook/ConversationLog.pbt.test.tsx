import { render } from '@testing-library/react';
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { WITNESSES } from '../../engine';
import type { Narration } from '../../engine';
import type { Witness } from '../../sim';
import { BOUNDARY_CURSORS, TESTIMONY_PER_WITNESS } from '../constants';
import { copy } from '../copy';
import { roomAskDecision } from '../room/room-ask';
import { TestimonyView } from '../panels/TestimonyView';
import type { Action } from '../state/actions';
import { CaseDataContext, DispatchContext } from '../state/context';
import { reducer } from '../state/reducer';
import { shownConversation } from '../state/selectors';
import type { QuestionLabel, UiState } from '../state/state';
import {
  askTextArb,
  caseDataFor,
  cursorArb,
  narrationPool,
  readyState,
} from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';

/**
 * P5: the Conversation_Log shows nothing after the Cursor (2.2, 11.6, 11.7,
 * 11.9, 20.6). The runs ask questions the way the page and the room do, and
 * every reply cites only entries up to the cursor it was asked at, as the
 * narrator guarantees.
 */

const full = caseDataFor();
let pool: readonly Narration[] = [];

beforeAll(async () => {
  pool = await narrationPool(full);
});

type Op =
  | { kind: 'cursor'; t: number }
  | { kind: 'witness'; pick: number }
  /** A Witnesses page question to the selected witness (always sends). */
  | { kind: 'ask'; text: string | null; reply: boolean }
  /** A room activation of a witness, through `roomAskDecision` (D24). */
  | { kind: 'room'; pick: number; reply: boolean };

/** The newest pool reply of the witness that does not look past `cursor`. */
function bodyAt(witness: Witness, cursor: number): Narration {
  const own = pool.filter(
    (n) =>
      n.witness === witness && n.kind === 'testimony' && n.cursor <= cursor,
  );
  return own[own.length - 1] ?? { kind: 'silent', witness, cursor };
}

function run(ops: readonly Op[]): UiState {
  let state = readyState(full);
  let seq = 0;
  const step = (action: Action): void => {
    state = reducer(state, action);
  };
  const send = (
    witness: Witness,
    question: QuestionLabel,
    reply: boolean,
  ): void => {
    seq += 1;
    step({
      type: 'questionSent',
      seq,
      witness,
      cursor: state.cursor,
      question,
    });
    if (reply) {
      step({
        type: 'narrationReceived',
        seq,
        body: bodyAt(witness, state.cursor),
        live: 'skipped',
      });
    }
  };
  for (const op of ops) {
    if (op.kind === 'cursor') {
      step({ type: 'cursorSet', t: op.t });
    } else if (op.kind === 'witness') {
      const w = WITNESSES[op.pick % WITNESSES.length];
      if (w !== undefined) step({ type: 'witnessSelected', witness: w });
    } else if (op.kind === 'ask') {
      send(
        state.selectedWitness,
        op.text === null
          ? { kind: 'intent', intent: 'observe' }
          : { kind: 'text', text: op.text },
        op.reply,
      );
    } else {
      const w = WITNESSES[op.pick % WITNESSES.length];
      if (w === undefined) continue;
      const reuse = roomAskDecision(state, w);
      step({ type: 'roomWitnessActivated', witness: w, reuse });
      if (reuse === 'send')
        send(w, { kind: 'intent', intent: 'observe' }, op.reply);
    }
  }
  return state;
}

const pickArb = fc.integer({ min: 0, max: 2 });
const opArb: fc.Arbitrary<Op> = fc.oneof(
  { weight: 3, arbitrary: cursorArb.map((t): Op => ({ kind: 'cursor', t })) },
  {
    weight: 2,
    arbitrary: pickArb.map((pick): Op => ({ kind: 'witness', pick })),
  },
  {
    weight: 4,
    arbitrary: fc
      .record({
        text: fc.option(askTextArb, { nil: null }),
        reply: fc.boolean(),
      })
      .map((r): Op => ({ kind: 'ask', ...r })),
  },
  {
    weight: 4,
    arbitrary: fc
      .record({ pick: pickArb, reply: fc.boolean() })
      .map((r): Op => ({ kind: 'room', ...r })),
  },
);
const prefixArb = fc.array(opArb, { maxLength: 8 });

/** Asked late, then scrubbed back: the hidden marker shows. */
const lateThenBackArb: fc.Arbitrary<Op[]> = fc
  .tuple(prefixArb, pickArb, askTextArb, fc.integer({ min: 0, max: 659 }))
  .map(([prefix, pick, text, before]) => [
    ...prefix,
    { kind: 'cursor', t: 660 },
    { kind: 'witness', pick },
    { kind: 'ask', text, reply: true },
    { kind: 'cursor', t: before },
  ]);

/** A room ask repeated at the same Cursor: the exchange is shown again. */
const repeatRoomArb: fc.Arbitrary<Op[]> = fc
  .tuple(prefixArb, pickArb, fc.integer({ min: 300, max: 900 }))
  .map(([prefix, pick, t]) => [
    ...prefix,
    { kind: 'cursor', t },
    { kind: 'room', pick, reply: true },
    { kind: 'room', pick, reply: true },
  ]);

/** More than 20 questions to one witness: the cap is reached. */
const manyQuestionsArb: fc.Arbitrary<Op[]> = fc
  .tuple(
    pickArb,
    fc.array(askTextArb, {
      minLength: TESTIMONY_PER_WITNESS + 1,
      maxLength: TESTIMONY_PER_WITNESS + 4,
    }),
    cursorArb,
  )
  .map(([pick, texts, t]) => [
    { kind: 'witness', pick },
    { kind: 'cursor', t },
    ...texts.map((text): Op => ({ kind: 'ask', text, reply: true })),
  ]);

const runArb: fc.Arbitrary<{ branch: string; ops: Op[] }> = fc.oneof(
  {
    weight: 4,
    arbitrary: fc
      .array(opArb, { maxLength: 24 })
      .map((ops) => ({ branch: 'generic', ops })),
  },
  {
    weight: 3,
    arbitrary: lateThenBackArb.map((ops) => ({ branch: 'late', ops })),
  },
  {
    weight: 3,
    arbitrary: repeatRoomArb.map((ops) => ({ branch: 'repeat', ops })),
  },
  {
    weight: 2,
    arbitrary: manyQuestionsArb.map((ops) => ({ branch: 'many', ops })),
  },
);

function renderLog(data: typeof full, state: UiState) {
  const out = render(
    <DispatchContext.Provider value={() => undefined}>
      <CaseDataContext.Provider value={data}>
        <TestimonyView
          state={state}
          mode="conversation"
          revealSeq={state.witnessPanel.revealSeq}
        />
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  return {
    html: out.container.outerHTML.replace(/_r_[0-9a-z]+_/g, 'ID'),
    text: out.container.textContent ?? '',
    rows: out.container.querySelectorAll('.gs-conversation > li').length,
    unmount: out.unmount,
  };
}

const count = (text: string, needle: string): number =>
  text.split(needle).length - 1;

describe('P5: the conversation log shows nothing after the Cursor', () => {
  it('renders the same from the truncated ledger, with at most one marker, one tag and 20 exchanges', () => {
    const seen = { late: 0, repeat: 0, many: 0, marker: 0, again: 0, cap: 0 };
    fc.assert(
      fc.property(runArb, ({ branch, ops }) => {
        if (branch === 'late' || branch === 'repeat' || branch === 'many') {
          seen[branch] += 1;
        }
        const state = run(ops);
        const c = state.cursor;
        const cut = caseDataFor(truncated(defaultLedger(), c));
        const a = renderLog(full, state);
        const b = renderLog(cut, state);
        try {
          expect(b.html).toBe(a.html);
          const markers = count(a.text, copy.conversation.hidden);
          const tags = count(a.text, copy.conversation.shownAgainTag);
          expect(markers).toBeLessThanOrEqual(1);
          expect(tags).toBeLessThanOrEqual(1);
          expect(a.rows - markers).toBeLessThanOrEqual(TESTIMONY_PER_WITNESS);
          // No exchange after the Cursor, and "Shown again" only at the Cursor.
          const shown = shownConversation(state, state.selectedWitness);
          for (const row of shown) {
            if (!row.hidden) expect(row.record.cursor).toBeLessThanOrEqual(c);
          }
          if (tags === 1) {
            const seq = state.witnessPanel.revealSeq;
            const record = state.testimony.find((r) => r.seq === seq);
            expect(record?.cursor).toBe(c);
          }
          for (const e of full.ledger.entries) {
            if (e.t > c) expect(a.html).not.toContain(e.id);
          }
          seen.marker += markers;
          seen.again += tags;
          if (a.rows - markers === TESTIMONY_PER_WITNESS) seen.cap += 1;
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      {
        numRuns: 100,
        examples: BOUNDARY_CURSORS.map(
          (t) =>
            [
              {
                branch: 'late',
                ops: [
                  { kind: 'cursor', t: 660 },
                  { kind: 'ask', text: null, reply: true },
                  { kind: 'cursor', t },
                ] as Op[],
              },
            ] as [{ branch: string; ops: Op[] }],
        ),
      },
    );
    // Each branch came from its own arbitrary and reached its goal.
    expect(seen.late).toBeGreaterThan(10);
    expect(seen.repeat).toBeGreaterThan(10);
    expect(seen.many).toBeGreaterThan(5);
    expect(seen.marker).toBeGreaterThan(5);
    expect(seen.again).toBeGreaterThan(5);
    expect(seen.cap).toBeGreaterThan(3);
  }, 60_000);
});
