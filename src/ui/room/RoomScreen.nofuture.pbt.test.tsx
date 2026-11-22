import { waitFor } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CASE_1_ENGINE, WITNESSES, narrate } from '../../engine';
import type { Witness } from '../../sim';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import type { CaseData } from '../data/load-case';
import { buildNarrateRequest } from '../narration/request-body';
import type { Action } from '../state/actions';
import { reducer } from '../state/reducer';
import { hiddenPinCount } from '../state/selectors';
import type { NotebookPage, TestimonyBody, UiState } from '../state/state';
import {
  OBSERVE,
  caseDataFor,
  readyState,
  stepActions,
  stepArb,
} from '../test-support/arbitraries';
import type { Step } from '../test-support/arbitraries';
import { collectDomTokens, futureOnlyTokens } from '../test-support/dom-tokens';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { renderPanel } from '../test-support/render';
import { createSceneStub } from '../test-support/scene-stub';
import { RoomScreen } from './RoomScreen';
import type { Ticker } from './ticker';

/**
 * P11 and P12 render the whole Room_Screen for every case. The ledger is built
 * once, here (20.5). Each case renders one Notebook state and one room view,
 * both drawn from dedicated weighted arbitraries, so every branch has an
 * expected count of at least 40 over `NUM_RUNS` cases and the final test of
 * each property checks that it was reached.
 */
const FULL = caseDataFor(defaultLedger());

const NO_ASK = (): void => undefined;
/** Playback never advances in these renders: the state alone is under test. */
const INERT_TICKER: Ticker = {
  now: () => 0,
  request: () => 0,
  cancel: () => undefined,
};

/** Cases per property: 250 / 6 Notebook states is 41.7 and 250 / 2 room views is 125 per branch. */
const NUM_RUNS = 250;
/**
 * The branch count each property must reach. The design target is an average of
 * 40, so the floor keeps a margin for the spread of random draws (about 6).
 */
const FLOOR = 20;

type NotebookView =
  'closed' | 'machines' | 'machines-hood' | 'witnesses' | 'clues' | 'accuse';
const NOTEBOOK_VIEWS: readonly NotebookView[] = [
  'closed',
  'machines',
  'machines-hood',
  'witnesses',
  'clues',
  'accuse',
];
type RoomView = 'scene' | 'backdrop';
const ROOM_VIEWS: readonly RoomView[] = ['scene', 'backdrop'];

// One dedicated arbitrary per branch, equally weighted.
const notebookViewArb: fc.Arbitrary<NotebookView> = fc.oneof(
  ...NOTEBOOK_VIEWS.map((view) => ({
    weight: 1,
    arbitrary: fc.constant<NotebookView>(view),
  })),
);
const roomViewArb: fc.Arbitrary<RoomView> = fc.oneof(
  ...ROOM_VIEWS.map((view) => ({
    weight: 1,
    arbitrary: fc.constant<RoomView>(view),
  })),
);

/** A state in which the Notebook is open on a Page, reached as the UI reaches it (Notebook button, then a tab). */
function withNotebook(state: UiState, view: NotebookView): UiState {
  if (view === 'closed') return reducer(state, { type: 'notebookClosed' });
  const page: NotebookPage = view === 'machines-hood' ? 'machines' : view;
  let next = reducer(state, { type: 'notebookOpened' });
  next = reducer(next, { type: 'pageSelected', page });
  const wantHood = view === 'machines-hood';
  if (next.notebook.underTheHood !== wantHood) {
    next = reducer(next, { type: 'underTheHoodToggled' });
  }
  return next;
}

let webgl = false;
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
    kind: string,
  ) => (webgl && kind === 'webgl2' ? {} : null)) as never);
});
afterEach(() => {
  webgl = false;
  vi.restoreAllMocks();
});

/** React ids differ between renders; every other byte of the DOM must match. */
function normalise(html: string): string {
  return html.replace(/(?:«r[0-9a-z]*»|:r[0-9a-z]*:|_r_[0-9a-z]+_)/g, 'ID');
}

async function renderRoom(state: UiState, room: RoomView) {
  if (state.load.status !== 'ready') throw new Error('state is not ready');
  const data = state.load.data;
  webgl = room === 'scene';
  const stub = room === 'scene' ? createSceneStub() : null;
  const out = renderPanel(
    <RoomScreen
      state={state}
      data={data}
      ask={NO_ASK}
      ticker={INERT_TICKER}
      {...(stub === null ? {} : { sceneLoader: stub.loader })}
    />,
    { state, data },
  );
  if (stub === null) {
    // No WebGL: the Backdrop stands in once the slot reports itself unavailable.
    await waitFor(() =>
      expect(out.container.querySelector('.gs-hotspots')).not.toBeNull(),
    );
  } else {
    await waitFor(() =>
      expect(
        out.container.querySelector('[data-testid="scene-stub"]'),
      ).not.toBeNull(),
    );
  }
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

/** How often each branch was rendered, so a property cannot pass by never reaching one. */
interface Coverage {
  notebook: Map<NotebookView, number>;
  room: Map<RoomView, number>;
  hiddenPins: number;
}
function newCoverage(): Coverage {
  return {
    notebook: new Map(NOTEBOOK_VIEWS.map((v) => [v, 0])),
    room: new Map(ROOM_VIEWS.map((v) => [v, 0])),
    hiddenPins: 0,
  };
}
function record(
  seen: Coverage,
  view: NotebookView,
  room: RoomView,
  state: UiState,
  index: CaseData['index'],
): void {
  seen.notebook.set(view, (seen.notebook.get(view) ?? 0) + 1);
  seen.room.set(room, (seen.room.get(room) ?? 0) + 1);
  if (hiddenPinCount(state, index) > 0) seen.hiddenPins += 1;
}
function expectReached(seen: Coverage): void {
  for (const view of NOTEBOOK_VIEWS) {
    expect(
      seen.notebook.get(view),
      `Notebook state ${view}`,
    ).toBeGreaterThanOrEqual(FLOOR);
  }
  for (const room of ROOM_VIEWS) {
    expect(seen.room.get(room), `room view ${room}`).toBeGreaterThanOrEqual(
      FLOOR,
    );
  }
}

describe('P11: truncation equivalence of the whole room', () => {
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
  // Pins taken late in the case, so every earlier cursor holds Hidden_Pins.
  const hiddenPinSteps: Step[] = [
    { kind: 'cursor', t: WINDOW_END_T },
    { kind: 'pin', mode: 'visible', pick: 5000 },
    { kind: 'pin', mode: 'visible', pick: 1234 },
    { kind: 'pin', mode: 'visible', pick: 99 },
    { kind: 'witness', pick: 2 },
  ];
  // Hidden_Pins from late pins, or none: each a dedicated arbitrary.
  const pinsArb: fc.Arbitrary<Step[]> = fc.oneof(
    { weight: 1, arbitrary: fc.constant<Step[]>([]) },
    { weight: 1, arbitrary: fc.constant<Step[]>(hiddenPinSteps) },
  );
  const caseArb = fc.record({
    steps: fc.array(stateSteps, { minLength: 0, maxLength: 12 }),
    late: pinsArb,
    c: cursorArb,
    ask: fc.option(fc.nat(WITNESSES.length - 1), { nil: null }),
    view: notebookViewArb,
    room: roomViewArb,
  });
  type Case = {
    steps: Step[];
    late: Step[];
    c: number;
    ask: number | null;
    view: NotebookView;
    room: RoomView;
  };

  // Each boundary cursor with Hidden_Pins, rotating through the Notebook states and both room views.
  const examples = BOUNDARY_CURSORS.map((c, i): [Case] => [
    {
      steps: [],
      late: hiddenPinSteps,
      c,
      ask: 2,
      view: NOTEBOOK_VIEWS[i % NOTEBOOK_VIEWS.length] as NotebookView,
      room: ROOM_VIEWS[i % ROOM_VIEWS.length] as RoomView,
    },
  ]);

  const seen = newCoverage();

  async function check({
    steps,
    late,
    c,
    ask,
    view,
    room,
  }: Case): Promise<void> {
    const reached = await fold([...steps, ...late], FULL, readyState(FULL));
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
    full = withNotebook(full, view);
    cutState = withNotebook(cutState, view);
    record(seen, view, room, full, FULL.index);
    const a = await renderRoom(full, room);
    const b = await renderRoom(cutState, room);
    expect(a.html, `cursor ${c}, ${view}, ${room}`).toBe(b.html);
  }

  it('renders the same DOM from the full ledger and the truncated ledger', async () => {
    await fc.assert(fc.asyncProperty(caseArb, check), {
      numRuns: NUM_RUNS,
      examples,
    });
    expectReached(seen);
    expect(seen.hiddenPins, 'cases holding Hidden_Pins').toBeGreaterThanOrEqual(
      FLOOR,
    );
  }, 600_000);
});

describe('P12: the DOM shows nothing from after the cursor', () => {
  const sequenceArb = fc.record({
    steps: fc.array(stepArb, { minLength: 1, maxLength: 25 }),
    view: notebookViewArb,
    room: roomViewArb,
  });
  type Case = { steps: Step[]; view: NotebookView; room: RoomView };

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
  // Repeated room and Machine_Card asks at one Cursor, then a scrub back (D24).
  const repeatedAsk: Step[] = [
    { kind: 'cursor', t: 660 },
    { kind: 'roomWitness', pick: 0, reply: 'fresh', again: true },
    { kind: 'machineAsk', pick: 0, reply: 'fresh', again: true },
    { kind: 'cursor', t: 300 },
  ];
  // Each pinned sequence is rendered on every Notebook state and both room views.
  const examples = [
    scrubBack,
    lateAccusation,
    guideReplayAsk,
    repeatedAsk,
  ].flatMap((steps) =>
    NOTEBOOK_VIEWS.map((view, i): [Case] => [
      {
        steps,
        view,
        room: ROOM_VIEWS[i % ROOM_VIEWS.length] as RoomView,
      },
    ]),
  );

  const seen = newCoverage();

  it('has no future ID and no Future-only token after any generated sequence', async () => {
    await fc.assert(
      fc.asyncProperty(sequenceArb, async ({ steps, view, room }) => {
        const reached = await fold(steps, FULL, readyState(FULL));
        const state = withNotebook(reached, view);
        record(seen, view, room, state, FULL.index);
        const { tokens } = await renderRoom(state, room);
        const findings = futureOnlyTokens(tokens, FULL.ledger, state.cursor);
        expect(findings, `cursor ${state.cursor}, ${view}, ${room}`).toEqual(
          [],
        );
      }),
      { numRuns: NUM_RUNS, examples },
    );
    expectReached(seen);
  }, 600_000);
});
