import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Verdict } from '../../engine';
import type { EvidenceLedger } from '../../sim';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { copy } from '../copy';
import { buildLedgerIndex } from '../data/ledger-index';
import type { LedgerIndex } from '../data/ledger-index';
import type { Action } from '../state/actions';
import { reducer } from '../state/reducer';
import { effectiveResult } from '../state/selectors';
import { createInitialState } from '../state/state';
import type { GuideProgress, GuideStep, UiState } from '../state/state';
import { applyActions, caseDataFor, readyState } from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { latchLeads, leadSatisfied, openLead } from './leads';
import { foremanNoteFor } from './guide';
import type { NoteKey } from './guide';

const data = caseDataFor();
const index = data.index;
const NUM_RUNS = 200;

const LEADS: readonly GuideStep[] = [1, 2, 3, 4];
const KEYS: readonly NoteKey[] = [
  ...LEADS,
  'supported',
  'contradicted',
  'insufficient',
];

/** The index of the ledger as known at `c`, built once per cursor. */
const truncatedIndexes = new Map<number, LedgerIndex>();
function truncatedIndex(c: number): LedgerIndex {
  let found = truncatedIndexes.get(c);
  if (found === undefined) {
    const ledger: EvidenceLedger = truncated(defaultLedger(), c);
    found = buildLedgerIndex(ledger);
    truncatedIndexes.set(c, found);
  }
  return found;
}

const ID_PATTERN = /EV-[A-Z]+/;
const TIME_PATTERN = /\d{1,2}:\d{2}/;
// A number that stands alone, as a reading would. "16x" is a speed name, not a value.
const VALUE_PATTERN = /(?<![\w.])\d+(?:\.\d+)?(?![\w])/;

const cursorArb = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 0, max: WINDOW_END_T }) },
  { weight: 2, arbitrary: fc.constantFrom(...BOUNDARY_CURSORS) },
);

const SOLVING = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'] as const;
const PIN_IDS = [...SOLVING, 'EV-ALM-1', 'EV-NOTE-1'] as const;

const motorHeat: Action[] = [
  { type: 'hypothesisSelected', hypothesis: 'H1-motor-thermal' },
  { type: 'accused' },
];
const jam: Action[] = [
  { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
  { type: 'accused' },
];
const pinsAt380: Action[] = SOLVING.map((id) => ({ type: 'pin', id }));

const PLAYBACK_ACTIONS: readonly Action['type'][] = [
  'playbackTick',
  'playToggled',
  'playbackPaused',
  'speedSet',
];

/** One ordinary action, or an accusation (a choice and an accuse, which need each other). */
const oneActionArb: fc.Arbitrary<Action[]> = fc.oneof(
  { weight: 4, arbitrary: cursorArb.map((t): Action[] => [{ type: 'cursorSet', t }]) },
  { weight: 2, arbitrary: fc.integer({ min: -60, max: 60 }).map((delta): Action[] => [{ type: 'cursorStepped', delta }]) },
  { weight: 3, arbitrary: fc.constantFrom(...PIN_IDS).map((id): Action[] => [{ type: 'pin', id }]) },
  { weight: 3, arbitrary: fc.constantFrom(...PIN_IDS).map((id): Action[] => [{ type: 'unpin', id }]) },
  { weight: 3, arbitrary: fc.constantFrom('H1-motor-thermal', 'H2-bearing', 'H3-jam').map((hypothesis): Action[] => [{ type: 'hypothesisSelected', hypothesis: hypothesis as 'H1-motor-thermal' }, { type: 'accused' }]) },
  { weight: 3, arbitrary: fc.constantFrom(...PLAYBACK_ACTIONS).map((type): Action[] => [playbackAction(type)]) },
  { weight: 1, arbitrary: fc.constant<Action[]>([{ type: 'guideSkipped' }]) },
  { weight: 1, arbitrary: fc.constant<Action[]>([{ type: 'guideAcknowledged' }]) },
  { weight: 1, arbitrary: fc.constant<Action[]>([{ type: 'notebookOpened' }]) },
);

function playbackAction(type: Action['type']): Action {
  if (type === 'speedSet') return { type: 'speedSet', speed: 16 };
  return { type } as Action;
}

const extraArb: fc.Arbitrary<Action[]> = fc
  .array(oneActionArb, { maxLength: 6 })
  .map((chunks) => chunks.flat());

const started = (progress: GuideProgress = { kind: 'not-started' }): UiState =>
  applyActions(
    createInitialState({ seanceOffline: false, guideProgress: progress }),
    { type: 'coldOpenDismissed' },
    { type: 'loadSucceeded', data },
  );

type Branch =
  | 'playback'
  | 'lead1'
  | 'lead2'
  | 'lead3'
  | 'lead4'
  | 'outOfOrder'
  | 'replay'
  | 'resume';

interface Run {
  branch: Branch;
  start: UiState;
  actions: Action[];
}

/** Each branch has its own weighted arbitrary, so a branch is never reached by chance only. */
const runArb: fc.Arbitrary<Run> = fc.oneof(
  {
    weight: 2,
    arbitrary: fc
      .tuple(
        fc.integer({ min: 0, max: WINDOW_END_T }),
        fc.array(fc.constantFrom(...PLAYBACK_ACTIONS), { minLength: 1, maxLength: 12 }),
      )
      .map(([c, types]) => ({
        branch: 'playback' as const,
        start: readyState(data, { cursor: c, maxVisited: c }),
        actions: types.map((type) => playbackAction(type)),
      })),
  },
  {
    weight: 2,
    arbitrary: extraArb.map((extra) => ({ branch: 'lead1' as const, start: started(), actions: [...motorHeat, ...extra] })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(fc.integer({ min: 0, max: 379 }), extraArb)
      .map(([t, extra]) => ({
        branch: 'lead2' as const,
        start: started({ kind: 'step', step: 2 }),
        actions: [{ type: 'cursorSet', t } as Action, ...extra],
      })),
  },
  {
    weight: 2,
    arbitrary: extraArb.map((extra) => ({
      branch: 'lead3' as const,
      start: started({ kind: 'step', step: 3 }),
      actions: [{ type: 'cursorSet', t: 380 } as Action, ...pinsAt380, ...extra],
    })),
  },
  {
    weight: 2,
    arbitrary: extraArb.map((extra) => ({ branch: 'lead4' as const, start: started(), actions: [...jam, ...extra] })),
  },
  {
    weight: 2,
    arbitrary: extraArb.map((extra) => ({
      branch: 'outOfOrder' as const,
      start: started({ kind: 'step', step: 2 }),
      actions: [
        { type: 'cursorSet', t: 380 } as Action,
        ...pinsAt380,
        { type: 'cursorSet', t: 300 } as Action,
        ...extra,
      ],
    })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(extraArb, extraArb)
      .map(([before, after]) => ({
        branch: 'replay' as const,
        start: started(),
        actions: [...before, ...motorHeat, { type: 'guideReplayed' } as Action, ...after],
      })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(fc.constantFrom<1 | 2 | 3 | 4>(1, 2, 3, 4), extraArb)
      .map(([step, extra]) => ({
        branch: 'resume' as const,
        start: started({ kind: 'step', step }),
        actions: extra,
      })),
  },
);

interface Seen {
  latches: Record<number, number>;
  closings: number;
  replayResets: number;
  playbackOnly: number;
}

/**
 * Runs the actions through the real reducer and checks every invariant after
 * each one. Returns what the run reached, so the vacuity guards can count it.
 */
function check(run: Run, seen: Seen): void {
  let state = run.start;
  for (const action of run.actions) {
    const before = state;
    state = reducer(before, action);
    const isReplay = action.type === 'guideReplayed';
    const playbackOnly = (PLAYBACK_ACTIONS as readonly string[]).includes(action.type);

    // Leads_Done only grows, except that Replay clears it first.
    if (!isReplay) {
      for (const lead of before.leadsDone) {
        expect(state.leadsDone, `${action.type} dropped Lead ${lead}`).toContain(lead);
      }
    } else {
      seen.replayResets += 1;
    }
    // A Lead latched by this action held its predicate after the action.
    for (const lead of state.leadsDone) {
      if (!isReplay && before.leadsDone.includes(lead)) continue;
      expect(
        leadSatisfied(lead, state, index),
        `Lead ${lead} latched by ${action.type} without its predicate`,
      ).toBe(true);
      seen.latches[lead] = (seen.latches[lead] ?? 0) + 1;
    }
    // Playback alone latches nothing (8.4).
    if (playbackOnly) {
      seen.playbackOnly += 1;
      expect(state.leadsDone, `${action.type} latched a Lead`).toEqual(before.leadsDone);
    }
    // A running guide is on the open Lead.
    if (state.guide.status === 'running') {
      expect(state.guide.step).toBe(openLead(state.leadsDone));
    }
    // The closing note starts with the verdict of the Effective_Verdict (8.5).
    if (state.guide.status === 'closing' && before.guide.status !== 'closing') {
      seen.closings += 1;
      expect(state.guide.verdict).toBe(effectiveResult(state)?.result.verdict);
    }
  }
}

describe('P-G2: Leads latch monotonically between replays, and only on their predicate (8.2 to 8.4)', () => {
  it('holds every Lead invariant over generated runs, and reaches every branch', () => {
    const counts: Record<Branch, number> = {
      playback: 0,
      lead1: 0,
      lead2: 0,
      lead3: 0,
      lead4: 0,
      outOfOrder: 0,
      replay: 0,
      resume: 0,
    };
    const seen: Seen = { latches: {}, closings: 0, replayResets: 0, playbackOnly: 0 };
    fc.assert(
      fc.property(runArb, (run) => {
        counts[run.branch] += 1;
        check(run, seen);
      }),
      { numRuns: NUM_RUNS },
    );
    // Vacuity guards: each branch ran, and the invariant was exercised.
    for (const branch of Object.keys(counts) as Branch[]) {
      expect(counts[branch], `${branch} runs`).toBeGreaterThan(10);
    }
    for (const lead of LEADS) {
      expect(seen.latches[lead] ?? 0, `Lead ${lead} latched`).toBeGreaterThan(0);
    }
    expect(seen.closings).toBeGreaterThan(0);
    expect(seen.replayResets).toBeGreaterThan(10);
    expect(seen.playbackOnly).toBeGreaterThan(10);
  }, 120_000);

  it('gives every Lead note the same text from the Ledger and from truncated(c), with no ID, value or time', () => {
    let alarmVariants = 0;
    let plainVariants = 0;
    fc.assert(
      fc.property(fc.constantFrom(...KEYS), cursorArb, (key, c) => {
        const full = foremanNoteFor(key, { cursor: c }, index);
        const cut = foremanNoteFor(key, { cursor: c }, truncatedIndex(c));
        expect(cut).toEqual(full);
        for (const text of [full.title, full.text]) {
          expect(text).not.toMatch(ID_PATTERN);
          expect(text).not.toMatch(TIME_PATTERN);
          // Line 3 is the line's name, not a reading.
          expect(text.replaceAll('Line 3', 'the line')).not.toMatch(VALUE_PATTERN);
        }
        expect(full.cursorRef).toBeLessThanOrEqual(c);
        if (key === 2) {
          const alarms = index.alarmsUpTo(c);
          const alarmText = copy.foreman.leads[1]?.text ?? '';
          const variant = full.text === alarmText;
          expect(variant).toBe(alarms.length > 0);
          if (variant) {
            alarmVariants += 1;
            expect(full.cursorRef).toBe(alarms[0]?.t);
          } else {
            plainVariants += 1;
            expect(full.text).toBe(copy.foreman.lead2NoAlarm);
            expect(full.cursorRef).toBe(0);
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
    expect(alarmVariants).toBeGreaterThan(0);
    expect(plainVariants).toBeGreaterThan(0);
  }, 60_000);

  it('gives the closing note the verdict word of the key (8.5)', () => {
    for (const verdict of ['supported', 'contradicted', 'insufficient'] as Verdict[]) {
      expect(foremanNoteFor(verdict, { cursor: 0 }, index)).toEqual({
        ...copy.foreman.closing[verdict],
        cursorRef: 0,
      });
    }
  });

  it('latches the satisfied Leads of any state, in one pass, to the same set again', () => {
    fc.assert(
      fc.property(runArb, ({ start, actions }) => {
        const end = actions.reduce(reducer, start);
        const again = latchLeads(end, index);
        expect(again.leadsDone).toEqual(end.leadsDone);
      }),
      { numRuns: 100 },
    );
  }, 60_000);
});
