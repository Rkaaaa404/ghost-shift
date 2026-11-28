import { waitFor } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CASE_1_ENGINE, WITNESSES, narrate } from '../../engine';
import type { Verdict } from '../../engine';
import type { Witness } from '../../sim';
import { ShellContext } from '../components/ShellControls';
import type { ShellSettings } from '../components/ShellControls';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import type { CaseData } from '../data/load-case';
import { buildNarrateRequest } from '../narration/request-body';
import { beginLead } from '../onboarding/guide';
import type { Action } from '../state/actions';
import { reducer } from '../state/reducer';
import { hiddenPinCount } from '../state/selectors';
import type {
  GuideStep,
  HintTier,
  TestimonyBody,
  UiState,
} from '../state/state';
import {
  OBSERVE,
  caseDataFor,
  lateThenBackArb,
  readyState,
  repeatedRoomAskArb,
  stepActions,
  stepArb,
} from '../test-support/arbitraries';
import type { Step } from '../test-support/arbitraries';
import { collectDomTokens, futureOnlyTokens } from '../test-support/dom-tokens';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { renderPanel, renderWithReducer } from '../test-support/render';
import {
  openHintPopover,
  openHintTier,
  pressForeman,
} from '../test-support/room';
import { createSceneStub } from '../test-support/scene-stub';
import { RoomScreen } from './RoomScreen';
import { roomAskDecision } from './room-ask';
import type { Ticker } from './ticker';

/**
 * P11 and P12 render the whole Room_Screen for every case. The ledger is built
 * once, here (20.5). Each case renders one side panel state and one room view,
 * both drawn from dedicated weighted arbitraries, so every branch has an
 * expected count of at least 35 over `NUM_RUNS` cases and the final test of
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

/**
 * Cases per property. P12: 300 / 7 side states is 42.9 per branch, and 300 / 3
 * room views is 100. P11 also draws one of 6 Guide views (the four Leads, the
 * closing note and none), so 360 / 6 is 60 per branch.
 */
const NUM_RUNS = 300;
const P11_RUNS = 360;
/**
 * The branch count each property must reach (a vacuity guard, not a check on
 * the room). Each branch averages about 40 with a spread of about 6. A floor of
 * 20 sat 3.5 spreads below that, and across the 15 tallies in this file a full
 * run drew 18 for one branch (closed Notebook, 2026-11-23). At 12, five spreads
 * below, a false failure is rarer than one in 100,000 runs, and every branch is
 * still rendered at least a dozen times.
 */
const FLOOR = 12;

/**
 * The side panel: closed; the Witness_Sheet of a sensor witness; The Logbook's
 * sheet; a human witness's sheet; a sheet with Under the hood open; Clues; Accuse
 * (room-simplification 7, 3.2).
 */
type SideView =
  'closed' | 'sensor' | 'logbook' | 'human' | 'hood' | 'clues' | 'accuse';
const SIDE_VIEWS: readonly SideView[] = [
  'closed',
  'sensor',
  'logbook',
  'human',
  'hood',
  'clues',
  'accuse',
];
/** One side panel state, with the witness a sheet view names. */
interface Side {
  view: SideView;
  witness: Witness;
}
const SENSOR_WITNESSES: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'bearing',
];
const HUMAN_WITNESSES: readonly Witness[] = ['day-shift', 'night-watch'];
/** One representative state per view, for the examples. */
const SIDE_EXAMPLES: readonly Side[] = [
  { view: 'closed', witness: 'belt' },
  { view: 'sensor', witness: 'belt' },
  { view: 'logbook', witness: 'logbook' },
  { view: 'human', witness: 'night-watch' },
  { view: 'hood', witness: 'stator' },
  { view: 'clues', witness: 'belt' },
  { view: 'accuse', witness: 'belt' },
];
/** `view-off`: WebGL and a scene are available but the Menu's "3D view" switch is off (Should 29.3). */
type RoomView = 'scene' | 'backdrop' | 'view-off';
const ROOM_VIEWS: readonly RoomView[] = ['scene', 'backdrop', 'view-off'];

/** The shell settings of a room whose "3D view" switch is off. */
const VIEW_OFF: ShellSettings = {
  soundAvailable: false,
  soundOn: false,
  toggleSound: () => undefined,
  reduceEffects: false,
  toggleReduceEffects: () => undefined,
  view3d: false,
  toggleView3d: () => undefined,
  replayColdOpen: () => undefined,
  cue: () => undefined,
  tape: () => undefined,
};

// One dedicated arbitrary per side view. Each sheet view draws its witness from its own arbitrary.
const sideArb: fc.Arbitrary<Side> = fc.oneof(
  {
    weight: 1,
    arbitrary: fc.constant<Side>({ view: 'closed', witness: 'belt' }),
  },
  {
    weight: 1,
    arbitrary: fc
      .constantFrom(...SENSOR_WITNESSES)
      .map((witness): Side => ({ view: 'sensor', witness })),
  },
  {
    weight: 1,
    arbitrary: fc.constant<Side>({ view: 'logbook', witness: 'logbook' }),
  },
  {
    weight: 1,
    arbitrary: fc
      .constantFrom(...HUMAN_WITNESSES)
      .map((witness): Side => ({ view: 'human', witness })),
  },
  {
    weight: 1,
    arbitrary: fc
      .constantFrom(...WITNESSES)
      .map((witness): Side => ({ view: 'hood', witness })),
  },
  {
    weight: 1,
    arbitrary: fc.constant<Side>({ view: 'clues', witness: 'belt' }),
  },
  {
    weight: 1,
    arbitrary: fc.constant<Side>({ view: 'accuse', witness: 'belt' }),
  },
);
const roomViewArb: fc.Arbitrary<RoomView> = fc.oneof(
  ...ROOM_VIEWS.map((view) => ({
    weight: 1,
    arbitrary: fc.constant<RoomView>(view),
  })),
);

type GuideView = 'off' | GuideStep | 'closing';
const GUIDE_VIEWS: readonly GuideView[] = ['off', 1, 2, 3, 4, 'closing'];
const guideViewArb: fc.Arbitrary<GuideView> = fc.oneof(
  ...GUIDE_VIEWS.map((view) => ({
    weight: 1,
    arbitrary: fc.constant<GuideView>(view),
  })),
);
const VERDICTS: readonly Verdict[] = [
  'supported',
  'contradicted',
  'insufficient',
];
const verdictArb: fc.Arbitrary<Verdict> = fc.constantFrom(...VERDICTS);

/** The Hint popover: closed, or open with this many tiers opened (tier 3 is the confirmed answer). */
type HintView = 'closed' | HintTier;
const HINT_VIEWS: readonly HintView[] = ['closed', 1, 2, 3];
const hintViewArb: fc.Arbitrary<HintView> = fc.oneof(
  ...HINT_VIEWS.map((view) => ({
    weight: 1,
    arbitrary: fc.constant<HintView>(view),
  })),
);

/** The Guide in the given view, started as the UI starts a step (so step 4 reads the state's own index). */
function withGuide(state: UiState, view: GuideView, verdict: Verdict): UiState {
  if (view === 'off' || state.load.status !== 'ready') return state;
  if (view === 'closing') {
    return { ...state, guide: { status: 'closing', verdict } };
  }
  return beginLead(state, view, state.load.data.index);
}

/** Opens Hint tiers 1..tier through the reducer, as the popover's buttons do. */
function withHints(state: UiState, view: HintView): UiState {
  if (view === 'closed') return state;
  let next = reducer(state, { type: 'hintTierOpened', tier: 1 });
  if (view >= 2) next = reducer(next, { type: 'hintTierOpened', tier: 2 });
  if (view === 3) next = reducer(next, { type: 'hintAnswerConfirmed' });
  return next;
}

/**
 * The side panel in the given view, reached as the UI reaches it: a room
 * activation opens the Witness_Sheet, the Notebook button opens the Notebook.
 */
function withSide(state: UiState, side: Side): UiState {
  const { view, witness } = side;
  if (view === 'closed') {
    return reducer(reducer(state, { type: 'witnessPanelClosed' }), {
      type: 'notebookClosed',
    });
  }
  if (view === 'clues' || view === 'accuse') {
    const opened = reducer(state, { type: 'notebookOpened' });
    return reducer(opened, { type: 'pageSelected', page: view });
  }
  let next = reducer(state, { type: 'notebookClosed' });
  next = reducer(next, {
    type: 'roomWitnessActivated',
    witness,
    reuse: roomAskDecision(next, witness),
  });
  const wantHood = view === 'hood';
  if (next.witnessPanel.underTheHood !== wantHood) {
    next = reducer(next, { type: 'witnessHoodToggled' });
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

/**
 * What a case does to the rendered room before the DOM is read. `popover` opens
 * the Hint popover; `hintTier` and `foreman` click through the real buttons
 * with the real reducer behind them (so the state changes as a player's would).
 */
interface Drive {
  popover?: boolean;
  hintTier?: HintTier;
  foreman?: 'primary' | 'skip';
}

async function renderRoom(state: UiState, room: RoomView, drive: Drive = {}) {
  if (state.load.status !== 'ready') throw new Error('state is not ready');
  const data = state.load.data;
  webgl = room !== 'backdrop';
  const stub = webgl ? createSceneStub() : null;
  const roomEl = (s: UiState) => (
    <RoomScreen
      state={s}
      data={data}
      ask={NO_ASK}
      ticker={INERT_TICKER}
      {...(stub === null ? {} : { sceneLoader: stub.loader })}
    />
  );
  const view = (s: UiState) =>
    room === 'view-off' ? (
      <ShellContext.Provider value={VIEW_OFF}>
        {roomEl(s)}
      </ShellContext.Provider>
    ) : (
      roomEl(s)
    );
  const live = drive.hintTier !== undefined || drive.foreman !== undefined;
  const out = live
    ? renderWithReducer(view, { state, data })
    : renderPanel(view(state), { state, data });
  if (stub === null || room === 'view-off') {
    // No WebGL, or the switch is off: the Backdrop stands in (once the slot reports itself unavailable).
    await waitFor(() =>
      expect(out.container.querySelector('.gs-hotspots')).not.toBeNull(),
    );
    // With the switch off the scene is never mounted, although it could attach.
    expect(
      out.container.querySelector('[data-testid="scene-stub"]'),
    ).toBeNull();
  } else {
    await waitFor(() =>
      expect(
        out.container.querySelector('[data-testid="scene-stub"]'),
      ).not.toBeNull(),
    );
  }
  if (drive.popover === true) await openHintPopover(out.user);
  if (drive.hintTier !== undefined) {
    await openHintTier(out.user, drive.hintTier);
  }
  if (drive.foreman !== undefined) await pressForeman(out.user, drive.foreman);
  const result = {
    html: normalise(out.container.outerHTML),
    tokens: collectDomTokens(out.container),
    popover: document.querySelector('.gs-hint') !== null,
    foreman: document.querySelector('.gs-foreman') !== null,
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
  onAction: (action: Action) => void = () => undefined,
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
    for (const action of actions) {
      onAction(action);
      state = reducer(state, action);
    }
  }
  return state;
}

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);

/** A tally of how often each branch was reached, so a property cannot pass by never reaching one. */
type Tally = Map<string, number>;
function newTally(keys: readonly (string | number)[]): Tally {
  return new Map(keys.map((k) => [String(k), 0]));
}
function bump(tally: Tally, key: string | number): void {
  tally.set(String(key), (tally.get(String(key)) ?? 0) + 1);
}
function expectReached(tally: Tally, label: string): void {
  for (const [key, count] of tally) {
    expect(count, `${label} ${key}`).toBeGreaterThanOrEqual(FLOOR);
  }
}

/** How often each branch was rendered. */
interface Coverage {
  notebook: Tally;
  room: Tally;
  hiddenPins: number;
}
function newCoverage(): Coverage {
  return {
    notebook: newTally(SIDE_VIEWS),
    room: newTally(ROOM_VIEWS),
    hiddenPins: 0,
  };
}
function record(
  seen: Coverage,
  side: Side,
  room: RoomView,
  state: UiState,
  index: CaseData['index'],
): void {
  bump(seen.notebook, side.view);
  bump(seen.room, room);
  if (hiddenPinCount(state, index) > 0) seen.hiddenPins += 1;
}
function expectCovered(seen: Coverage): void {
  expectReached(seen.notebook, 'Notebook state');
  expectReached(seen.room, 'room view');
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
    side: sideArb,
    room: roomViewArb,
    guide: guideViewArb,
    verdict: verdictArb,
    hint: hintViewArb,
  });
  type Case = {
    steps: Step[];
    late: Step[];
    c: number;
    ask: number | null;
    side: Side;
    room: RoomView;
    guide: GuideView;
    verdict: Verdict;
    hint: HintView;
  };

  // Each boundary cursor with Hidden_Pins, rotating through the Notebook states, both room views, every Guide view and every Hint view.
  const examples = BOUNDARY_CURSORS.map((c, i): [Case] => [
    {
      steps: [],
      late: hiddenPinSteps,
      c,
      ask: 2,
      side: SIDE_EXAMPLES[i % SIDE_EXAMPLES.length] as Side,
      room: ROOM_VIEWS[i % ROOM_VIEWS.length] as RoomView,
      guide: GUIDE_VIEWS[i % GUIDE_VIEWS.length] as GuideView,
      verdict: VERDICTS[i % VERDICTS.length] as Verdict,
      hint: HINT_VIEWS[i % HINT_VIEWS.length] as HintView,
    },
  ]);

  const seen = newCoverage();
  const guides = newTally(GUIDE_VIEWS);
  const hints = newTally(HINT_VIEWS);
  const tiers = newTally([1, 2, 3]);

  async function check({
    steps,
    late,
    c,
    ask,
    side,
    room,
    guide,
    verdict,
    hint,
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
    full = withHints(withGuide(withSide(full, side), guide, verdict), hint);
    cutState = withHints(
      withGuide(withSide(cutState, side), guide, verdict),
      hint,
    );
    record(seen, side, room, full, FULL.index);
    bump(guides, guide);
    bump(hints, hint);
    for (const tier of full.hints.record) {
      if (tier === 1 || tier === 2 || tier === 3) bump(tiers, tier);
    }
    const open = hint !== 'closed';
    const a = await renderRoom(full, room, { popover: open });
    const b = await renderRoom(cutState, room, { popover: open });
    expect(
      a.html,
      `cursor ${c}, ${side.view}, ${room}, ${guide}, ${hint}`,
    ).toBe(b.html);
    // The overlays are really on screen, so the equality is not vacuous.
    expect(a.popover, 'Hint popover shown').toBe(open);
    expect(a.foreman, 'Foreman_Note shown').toBe(guide !== 'off');
  }

  it('renders the same DOM from the full ledger and the truncated ledger', async () => {
    await fc.assert(fc.asyncProperty(caseArb, check), {
      numRuns: P11_RUNS,
      examples,
    });
    expectCovered(seen);
    expectReached(guides, 'Guide view');
    expectReached(hints, 'Hint view');
    expectReached(tiers, 'Hint tier recorded');
    expect(seen.hiddenPins, 'cases holding Hidden_Pins').toBeGreaterThanOrEqual(
      FLOOR,
    );
  }, 900_000);
});

type Overlay =
  'none' | 'hint-1' | 'hint-2' | 'hint-3' | 'foreman-primary' | 'foreman-skip';
const OVERLAYS: readonly Overlay[] = [
  'none',
  'hint-1',
  'hint-2',
  'hint-3',
  'foreman-primary',
  'foreman-skip',
];
const overlayArb: fc.Arbitrary<Overlay> = fc.oneof(
  ...OVERLAYS.map((overlay) => ({
    weight: 1,
    arbitrary: fc.constant<Overlay>(overlay),
  })),
);
/** What a case does in the DOM: open Hint tiers, or press a Foreman_Note button. */
function driveFor(overlay: Overlay): Drive {
  switch (overlay) {
    case 'none':
      return {};
    case 'hint-1':
      return { hintTier: 1 };
    case 'hint-2':
      return { hintTier: 2 };
    case 'hint-3':
      return { hintTier: 3 };
    case 'foreman-primary':
      return { foreman: 'primary' };
    case 'foreman-skip':
      return { foreman: 'skip' };
  }
}

type SequenceKind = 'generic' | 'late-back' | 'repeat';
const SEQUENCE_KINDS: readonly SequenceKind[] = [
  'generic',
  'late-back',
  'repeat',
];
// One dedicated arbitrary per kind: any sequence, one that asks or pins late
// and then scrubs back, and one that repeats room asks at one Cursor.
const sequenceArb: fc.Arbitrary<{ kind: SequenceKind; steps: Step[] }> =
  fc.oneof(
    {
      weight: 1,
      arbitrary: fc
        .array(stepArb, { minLength: 1, maxLength: 25 })
        .map((steps) => ({ kind: 'generic' as const, steps })),
    },
    {
      weight: 1,
      arbitrary: lateThenBackArb.map((steps) => ({
        kind: 'late-back' as const,
        steps,
      })),
    },
    {
      weight: 1,
      arbitrary: repeatedRoomAskArb.map((steps) => ({
        kind: 'repeat' as const,
        steps,
      })),
    },
  );

describe('P12: the DOM shows nothing from after the cursor', () => {
  const caseArb = fc.record({
    sequence: sequenceArb,
    side: sideArb,
    room: roomViewArb,
    overlay: overlayArb,
  });
  type Case = {
    sequence: { kind: SequenceKind; steps: Step[] };
    side: Side;
    room: RoomView;
    overlay: Overlay;
  };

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
  const pinned = [scrubBack, lateAccusation, guideReplayAsk, repeatedAsk];
  // Each pinned sequence is rendered on every side panel state and both room views.
  const examples: [Case][] = pinned.flatMap((steps) =>
    SIDE_EXAMPLES.map((side, i): [Case] => [
      {
        sequence: { kind: 'generic', steps },
        side,
        room: ROOM_VIEWS[i % ROOM_VIEWS.length] as RoomView,
        overlay: 'none',
      },
    ]),
  );
  // And once with each overlay (Hint tiers, Foreman_Note buttons).
  for (const steps of pinned) {
    OVERLAYS.filter((o) => o !== 'none').forEach((overlay, i) => {
      examples.push([
        {
          sequence: { kind: 'generic', steps },
          side: SIDE_EXAMPLES[(i + 1) % SIDE_EXAMPLES.length] as Side,
          room: ROOM_VIEWS[i % ROOM_VIEWS.length] as RoomView,
          overlay,
        },
      ]);
    });
  }

  const seen = newCoverage();
  const kinds = newTally(SEQUENCE_KINDS);
  const overlays = newTally(OVERLAYS);
  // Realized, not only drawn: the state really holds late asks or pins, or a
  // room ask really reused an exchange, and the overlay really shows.
  const lateBack = newTally(['late-back']);
  const repeats = newTally(['repeat']);
  const shown = newTally(['hint popover', 'foreman note']);

  it('has no future ID and no Future-only token after any generated sequence', async () => {
    await fc.assert(
      fc.asyncProperty(
        caseArb,
        async ({ sequence, side, room, overlay }: Case) => {
          const foreman = overlay.startsWith('foreman');
          const steps: Step[] = foreman
            ? [...sequence.steps, { kind: 'guide', mode: 'replay' }]
            : sequence.steps;
          let reused = false;
          const reached = await fold(steps, FULL, readyState(FULL), (a) => {
            if (a.type === 'roomWitnessActivated' && a.reuse !== 'send') {
              reused = true;
            }
          });
          // The primary button of the Foreman_Note exists only on the closing note (10.3).
          const guided =
            overlay === 'foreman-primary'
              ? withGuide(reached, 'closing', reached.current?.result.verdict ?? 'insufficient')
              : reached;
          const state = withSide(guided, side);
          record(seen, side, room, state, FULL.index);
          bump(kinds, sequence.kind);
          bump(overlays, overlay);
          if (
            sequence.kind === 'late-back' &&
            (hiddenPinCount(state, FULL.index) > 0 ||
              state.testimony.some((r) => r.cursor > state.cursor))
          ) {
            bump(lateBack, 'late-back');
          }
          if (sequence.kind === 'repeat' && reused) bump(repeats, 'repeat');
          const out = await renderRoom(state, room, driveFor(overlay));
          if (overlay.startsWith('hint') && out.popover) {
            bump(shown, 'hint popover');
          }
          if (foreman && state.guide.status !== 'off') {
            bump(shown, 'foreman note');
          }
          const findings = futureOnlyTokens(
            out.tokens,
            FULL.ledger,
            state.cursor,
          );
          expect(
            findings,
            `cursor ${state.cursor}, ${side.view}, ${room}`,
          ).toEqual([]);
        },
      ),
      { numRuns: NUM_RUNS, examples },
    );
    expectCovered(seen);
    expectReached(kinds, 'sequence kind');
    expectReached(overlays, 'overlay');
    expectReached(lateBack, 'realized');
    expectReached(repeats, 'realized');
    expectReached(shown, 'overlay on screen:');
  }, 900_000);
});
