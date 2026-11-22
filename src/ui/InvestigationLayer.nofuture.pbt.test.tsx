import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CASE_1_ENGINE, WITNESSES, narrate } from '../engine';
import type { Witness } from '../sim';
import { BOUNDARY_CURSORS, WINDOW_END_T } from './constants';
import type { CaseData } from './data/load-case';
import { buildNarrateRequest } from './narration/request-body';
import { InvestigationLayer } from './screens/InvestigationLayer';
import { reducer } from './state/reducer';
import type { Action } from './state/actions';
import type { TestimonyBody, UiState } from './state/state';
import {
  caseDataFor,
  readyState,
  stepActions,
  stepArb,
  OBSERVE,
} from './test-support/arbitraries';
import type { Step } from './test-support/arbitraries';
import { collectDomTokens, futureOnlyTokens } from './test-support/dom-tokens';
import { defaultLedger, truncated } from './test-support/ledgers';
import { renderPanel } from './test-support/render';

/**
 * P18 and P19 render the whole Investigation_Layer for every case, so they run
 * at a reduced count (20.3, 20.4) and build the ledger once, here (20.5).
 */
const FULL = caseDataFor(defaultLedger());

const NO_ASK = () => undefined;

/** React ids differ between renders; every other byte of the DOM must match. */
function normalise(html: string): string {
  return html.replace(/(?:«r[0-9a-z]*»|:r[0-9a-z]*:|_r_[0-9a-z]+_)/g, 'ID');
}

function renderLayer(state: UiState) {
  if (state.load.status !== 'ready') throw new Error('state is not ready');
  const data = state.load.data;
  const out = renderPanel(
    <InvestigationLayer state={state} data={data} ask={NO_ASK} />,
    { state, data },
  );
  const result = {
    html: normalise(out.container.outerHTML),
    tokens: collectDomTokens(out.container),
  };
  out.unmount();
  return result;
}

/** The same state over another case data (the load slot is the only difference). */
function withData(state: UiState, data: CaseData): UiState {
  return { ...state, load: { status: 'ready', data } };
}

/** What the narrator says for the selected question, from Local_Narrate. */
async function narrateFor(
  state: UiState,
  data: CaseData,
  witness: Witness,
): Promise<TestimonyBody> {
  const req = buildNarrateRequest(state, data, { intent: 'observe' }, witness);
  const result = await narrate(req, {
    ledger: data.ledger,
    config: CASE_1_ENGINE,
    cache: data.cache,
  });
  return result.ok ? result.value : { kind: 'no-answer' };
}

/** Asks `witness` at the state's cursor and applies the answer. */
async function askAt(
  state: UiState,
  data: CaseData,
  witness: Witness,
  seq: number,
): Promise<UiState> {
  const sent = reducer(state, {
    type: 'questionSent',
    seq,
    witness,
    cursor: state.cursor,
    question: OBSERVE,
  });
  const body = await narrateFor(sent, data, witness);
  return reducer(sent, {
    type: 'narrationReceived',
    seq,
    body,
    live: 'skipped',
  });
}

/** Folds steps through the real reducer; an ask step gets a real Local_Narrate answer at its cursor. */
async function fold(
  steps: readonly Step[],
  data: CaseData,
  start: UiState,
): Promise<UiState> {
  let state = start;
  let seq = 0;
  const ctx = { data, pool: [] };
  for (const step of steps) {
    if (step.kind === 'ask') {
      const witness = WITNESSES[step.pick % WITNESSES.length];
      if (witness === undefined) continue;
      seq += 1;
      if (step.reply === 'none') {
        state = reducer(state, {
          type: 'questionSent',
          seq,
          witness,
          cursor: state.cursor,
          question: OBSERVE,
        });
      } else {
        state = await askAt(state, data, witness, seq);
      }
      continue;
    }
    const actions: Action[] = stepActions(step, state, ctx, () => (seq += 1));
    for (const action of actions) state = reducer(state, action);
  }
  return state;
}

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);

describe('P18: truncation equivalence of the whole layer', () => {
  const stateSteps = stepArb.filter((s) =>
    [
      'cursor',
      'step',
      'previousEvent',
      'eventJump',
      'pin',
      'unpin',
      'witness',
    ].includes(s.kind),
  );
  const caseArb = fc.record({
    steps: fc.array(stateSteps, { minLength: 0, maxLength: 12 }),
    c: cursorArb,
    ask: fc.option(fc.nat(WITNESSES.length - 1), { nil: null }),
  });
  type Case = { steps: Step[]; c: number; ask: number | null };

  // Pins taken late in the case, so every earlier cursor holds Hidden_Pins.
  const hiddenPinSteps: Step[] = [
    { kind: 'cursor', t: WINDOW_END_T },
    { kind: 'pin', mode: 'visible', pick: 5000 },
    { kind: 'pin', mode: 'visible', pick: 1234 },
    { kind: 'pin', mode: 'visible', pick: 99 },
    { kind: 'witness', pick: 2 },
  ];
  const examples = BOUNDARY_CURSORS.map((c): [Case] => [
    { steps: hiddenPinSteps, c, ask: 2 },
  ]);

  async function check({ steps, c, ask }: Case): Promise<void> {
    const reached = await fold(steps, FULL, readyState(FULL));
    let full = reducer(reached, { type: 'cursorSet', t: c });
    const cut = caseDataFor(truncated(FULL.ledger, c));
    let cutState = withData(full, cut);
    if (ask !== null) {
      const witness = WITNESSES[ask];
      if (witness !== undefined) {
        // Each side asks its own narrator: the answers must agree too.
        full = await askAt(full, FULL, witness, 100);
        cutState = await askAt(cutState, cut, witness, 100);
      }
    }
    const a = renderLayer(full);
    const b = renderLayer(cutState);
    expect(a.html, `cursor ${c}`).toBe(b.html);
  }

  it('renders the same DOM from the full ledger and the truncated ledger', async () => {
    await fc.assert(fc.asyncProperty(caseArb, check), {
      numRuns: 15,
      examples,
    });
  }, 180_000);
});

describe('P19: the DOM shows nothing from after the cursor', () => {
  const sequenceArb = fc.array(stepArb, { minLength: 1, maxLength: 25 });

  // Accuse at the end of the case, then scrub back to a time before the evidence.
  const scrubBack: Step[] = [
    { kind: 'cursor', t: 660 },
    { kind: 'accuse', pick: 2 },
    { kind: 'reveal' },
    { kind: 'ask', pick: 2, reply: 'fresh', live: 'skipped' },
    { kind: 'cursor', t: 370 },
  ];
  // Found by this property: the guide's fixed total ("step n of 7") was not
  // counted as static text, so it read as a later reading's value at 339.
  const guideReplayAsk: Step[] = [
    { kind: 'cursor', t: 339 },
    { kind: 'guide', mode: 'replay' },
    { kind: 'askText', pick: 0, text: 'aaaaaa aaaaaa', reply: 'none' },
  ];
  const lateAccusation: Step[] = [
    { kind: 'cursor', t: 380 },
    { kind: 'pin', mode: 'visible', pick: 7 },
    { kind: 'accuse', pick: 0 },
    { kind: 'cursor', t: 339 },
  ];

  it('has no future ID and no Future-only token after any generated sequence', async () => {
    await fc.assert(
      fc.asyncProperty(sequenceArb, async (steps) => {
        const state = await fold(steps, FULL, readyState(FULL));
        const { tokens } = renderLayer(state);
        const findings = futureOnlyTokens(tokens, FULL.ledger, state.cursor);
        expect(findings, `cursor ${state.cursor}`).toEqual([]);
      }),
      { numRuns: 15, examples: [[scrubBack], [lateAccusation], [guideReplayAsk]] },
    );
  }, 180_000);
});
