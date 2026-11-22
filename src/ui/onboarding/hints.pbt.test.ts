import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { HYPOTHESIS_IDS, check } from '../../engine';
import type { Narration } from '../../engine';
import type { EvidenceId } from '../../sim';
import { copy } from '../copy';
import { buildLedgerIndex } from '../data/ledger-index';
import { objectiveInput, objectiveText } from '../room/objective';
import { effectiveResult } from '../state/selectors';
import type { HintSituation, UiState } from '../state/state';
import {
  caseDataFor,
  narrationPool,
  readyState,
  runSteps,
  stepsArb,
} from '../test-support/arbitraries';
import type { Step, StepContext } from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { currentNote } from './guide';
import { CASE_1_ANSWER } from './hint-table';
import { chooseHint, hintInputFor, openedTiers } from './hints';
import type { HintInput, HintView } from './hints';

const data = caseDataFor();
const { ledger, index } = data;
// A weight-2 branch of 16 averages 50 runs at 400, far above the "> 10"
// coverage checks; at 200 it averaged 25 and drew 9 about once in 200 runs.
const NUM_RUNS = 400;
let ctx: StepContext;

beforeAll(async () => {
  const pool: readonly Narration[] = await narrationPool(data);
  ctx = { data, pool };
});

const A = 'EV-SPD-015611' as EvidenceId;
const C = 'EV-SPD-015610' as EvidenceId;
const B = 'EV-STS-015620-B1' as EvidenceId;
const SOLVING: readonly EvidenceId[] = [A, C, B];
const LABEL = copy.hyp[CASE_1_ANSWER];

const ALL_IDS: readonly EvidenceId[] = ledger.entries.map((e) => e.id);

/** A scenario built to reach one Hint_Situation (or none in particular). */
interface Scenario {
  name: HintSituation | 'generic';
  cursor: number;
  pins: readonly EvidenceId[];
  /** Accusation made before the hints, so the Effective_Verdict exists. */
  accuse: { hypothesisPick: number } | null;
}

const between = (min: number, max: number): fc.Arbitrary<number> =>
  fc.integer({ min, max });

const scenarioArb: fc.Arbitrary<Scenario> = fc.oneof(
  {
    weight: 2,
    arbitrary: between(380, 900).map((cursor): Scenario => ({
      name: 'solved',
      cursor,
      pins: SOLVING,
      accuse: { hypothesisPick: 2 },
    })),
  },
  {
    // Before the belt slows there is nothing for the checker to point at.
    weight: 2,
    arbitrary: between(0, 370).map((cursor): Scenario => ({
      name: 'not-visible',
      cursor,
      pins: [],
      accuse: null,
    })),
  },
  {
    weight: 2,
    arbitrary: fc
      .tuple(between(371, 900), fc.constantFrom<EvidenceId[]>([], [C]))
      .map(([cursor, pins]): Scenario => ({
        name: 'find-change',
        cursor,
        pins,
        accuse: null,
      })),
  },
  {
    weight: 2,
    arbitrary: between(371, 900).map((cursor): Scenario => ({
      name: 'find-normal',
      cursor,
      pins: [A],
      accuse: null,
    })),
  },
  {
    weight: 2,
    arbitrary: between(380, 900).map((cursor): Scenario => ({
      name: 'find-strain',
      cursor,
      pins: [A, C],
      accuse: null,
    })),
  },
  {
    weight: 2,
    arbitrary: between(380, 900).map((cursor): Scenario => ({
      name: 'ready',
      cursor,
      pins: SOLVING,
      accuse: null,
    })),
  },
  {
    // Any cursor, any pins (visible and later ones), any accusation.
    weight: 4,
    arbitrary: fc
      .tuple(
        between(0, 900),
        fc.array(fc.constantFrom(...ALL_IDS, ...SOLVING), { maxLength: 8 }),
        fc.option(fc.nat(2), { nil: undefined }),
      )
      .map(([cursor, pins, pick]): Scenario => ({
        name: 'generic',
        cursor,
        pins: [...new Set(pins)],
        accuse: pick === undefined ? null : { hypothesisPick: pick },
      })),
  },
);

/** The state a scenario starts from, with its accusation made. */
function stateFor(s: Scenario): UiState {
  const start = readyState(data, {
    cursor: s.cursor,
    maxVisited: Math.max(660, s.cursor),
    pinSet: s.pins,
  });
  if (s.accuse === null) return start;
  const accuse: Step = { kind: 'accuse', pick: s.accuse.hypothesisPick };
  const trace = runSteps([accuse], ctx, start);
  return trace[trace.length - 1]?.after ?? start;
}

function inputFor(state: UiState, which: 'full' | 'truncated'): HintInput {
  const base = hintInputFor(state, data);
  if (which === 'full') return base;
  const cut = truncated(defaultLedger(), state.cursor);
  return { ...base, ledger: cut, index: buildLedgerIndex(cut) };
}

const ID_IN_TEXT = /EV-[A-Z]+(?:-[A-Z]+)?-\d+(?:-B\d)?/g;

function idsOf(view: HintView): string[] {
  const out: string[] = [];
  for (const t of view.tiers) {
    for (const chip of t.chips) out.push(...chip.ids);
    out.push(...(t.text.match(ID_IN_TEXT) ?? []));
    for (const chip of t.chips)
      out.push(...(chip.label.match(ID_IN_TEXT) ?? []));
  }
  return out;
}

describe('P6: hint no-future (18.5, 18.6, 18.10)', () => {
  it('chooses the same hint from the Ledger and from truncated(c), naming nothing later', () => {
    const counts: Record<Scenario['name'], number> = {
      solved: 0,
      'not-visible': 0,
      'find-change': 0,
      'find-normal': 0,
      'find-strain': 0,
      ready: 0,
      generic: 0,
    };
    let hiddenPinRuns = 0;
    fc.assert(
      fc.property(scenarioArb, (s) => {
        const state = stateFor(s);
        const full = chooseHint(inputFor(state, 'full'));
        const cut = chooseHint(inputFor(state, 'truncated'));
        expect(cut).toEqual(full);
        counts[s.name] += 1;
        // Each dedicated arbitrary reaches its situation.
        if (s.name !== 'generic') expect(full.situation).toBe(s.name);
        if (s.pins.some((id) => !index.isVisible(id, s.cursor))) {
          hiddenPinRuns += 1;
        }
        for (const id of idsOf(full)) {
          const t = index.tOf(id);
          expect(t, `${id} exists`).toBeDefined();
          expect(
            t as number,
            `${id} is visible at ${s.cursor}`,
          ).toBeLessThanOrEqual(s.cursor);
        }
        // Hint text holds no ID of its own; only chips do.
        for (const t of full.tiers) expect(t.text).not.toMatch(/EV-/);
      }),
      { numRuns: NUM_RUNS },
    );
    for (const name of Object.keys(counts) as (keyof typeof counts)[]) {
      expect(counts[name], `${name} runs`).toBeGreaterThan(10);
    }
    expect(hiddenPinRuns, 'runs with hidden pins').toBeGreaterThan(10);
  }, 60_000);

  it('chooses the same hint whatever Effective_Verdict is passed in, when it is not supported', () => {
    fc.assert(
      fc.property(
        between(0, 900),
        fc.constantFrom(...HYPOTHESIS_IDS.filter((h) => h !== 'H3-jam')),
        (cursor, hypothesis) => {
          const state = readyState(data, { cursor });
          const base = hintInputFor(state, data);
          const r = check(ledger, { hypothesis, pins: [], cursor });
          if (!r.ok) throw new Error('check failed');
          const withVerdict: HintInput = {
            ...base,
            effective: r.value,
          };
          expect(chooseHint(withVerdict)).toEqual(chooseHint(base));
        },
      ),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);
});

// ---- P10 ----

const hintSteps = (tiers: readonly (1 | 2 | 3)[]): Step[] =>
  tiers.map((tier): Step => ({ kind: 'hintTier', tier }));

type Confirmed = 'confirmed' | 'not-confirmed' | 'generic';

interface Run {
  confirmed: Confirmed;
  scenario: Scenario;
  steps: Step[];
}

const runArb: fc.Arbitrary<Run> = fc.oneof(
  {
    // Tier 3 asked for in order, so the answer is confirmed.
    weight: 3,
    arbitrary: scenarioArb.map((scenario): Run => ({
      confirmed: 'confirmed',
      scenario,
      steps: hintSteps([1, 2, 3]),
    })),
  },
  {
    // Tiers 1 and 2 only: the answer is never confirmed.
    weight: 3,
    arbitrary: fc
      .tuple(scenarioArb, fc.constantFrom<(1 | 2)[]>([1], [1, 2], [2], []))
      .map(([scenario, tiers]): Run => ({
        confirmed: 'not-confirmed',
        scenario,
        steps: hintSteps(tiers),
      })),
  },
  {
    weight: 3,
    arbitrary: fc
      .tuple(scenarioArb, stepsArb(20))
      .map(([scenario, steps]): Run => ({
        confirmed: 'generic',
        scenario,
        steps,
      })),
  },
);

describe('P10: the checker decides, onboarding narrates (14.5, 21.1, 21.6, R10)', () => {
  it('keeps the tracker, the notes and the hints within the checker verdict', () => {
    const situations: Record<HintSituation, number> = {
      solved: 0,
      'not-visible': 0,
      'find-change': 0,
      'find-normal': 0,
      'find-strain': 0,
      ready: 0,
    };
    const tier3 = { confirmed: 0, notConfirmed: 0 };
    fc.assert(
      fc.property(runArb, ({ scenario, steps, confirmed }) => {
        const start = stateFor(scenario);
        const trace = runSteps(steps, ctx, start);
        const states = [start, ...trace.map((e) => e.after)];
        let confirmations = 0;
        for (const e of trace) {
          const grew =
            e.after.hints.record.length > e.before.hints.record.length;
          if (grew && e.after.hints.record.at(-1) === 3) {
            // Only the confirmed answer opens tier 3.
            expect(e.action.type).toBe('hintAnswerConfirmed');
            confirmations += 1;
          }
          if (
            e.action.type === 'hintTierOpened' ||
            e.action.type === 'hintAnswerConfirmed' ||
            e.action.type === 'guideAcknowledged' ||
            e.action.type === 'guideSkipped' ||
            e.action.type === 'guideReplayed'
          ) {
            // No onboarding action changes the verdict.
            expect(e.after.current).toBe(e.before.current);
          }
        }
        expect(
          states[states.length - 1]?.hints.record.filter((t) => t === 3).length,
        ).toBe(confirmations);
        for (const state of states) {
          const solved = effectiveResult(state)?.result.verdict === 'supported';
          expect(
            objectiveText(objectiveInput(state, index)).includes(
              copy.objective.solved,
            ),
          ).toBe(solved);

          const view = chooseHint(hintInputFor(state, data));
          situations[view.situation] += 1;
          for (const t of view.tiers) {
            if (t.tier < 3) expect(t.text).not.toContain(LABEL);
            if (t.text.includes(LABEL)) {
              expect([
                'find-change',
                'find-normal',
                'find-strain',
                'ready',
              ]).toContain(view.situation);
            }
          }
          // What the popover shows: tier 3 only once it was confirmed.
          for (const t of openedTiers(view, state.hints.opened)) {
            if (t.tier === 3) expect(state.hints.record).toContain(3);
          }
          const note = currentNote(state.guide, state, index);
          if (note !== null) {
            expect(note.title).not.toContain(LABEL);
            expect(note.text).not.toContain(LABEL);
          }
        }
        if (confirmed === 'confirmed') {
          // Asked in order from a fresh state, the answer is confirmed unless the case is solved.
          if (!isSolved(start)) {
            expect(confirmations).toBe(1);
            tier3.confirmed += 1;
          }
        }
        if (confirmed === 'not-confirmed') {
          expect(confirmations).toBe(0);
          tier3.notConfirmed += 1;
        }
      }),
      { numRuns: NUM_RUNS },
    );
    for (const name of Object.keys(situations) as HintSituation[]) {
      expect(situations[name], `${name} states`).toBeGreaterThan(10);
    }
    expect(tier3.confirmed, 'runs that confirmed tier 3').toBeGreaterThan(10);
    expect(tier3.notConfirmed, 'runs that did not').toBeGreaterThan(10);
  }, 60_000);

  it('shows "Case solved" exactly when the checker says supported', () => {
    fc.assert(
      fc.property(scenarioArb, (s) => {
        const state = stateFor(s);
        const supported =
          effectiveResult(state)?.result.verdict === 'supported';
        const text = objectiveText(objectiveInput(state, index));
        expect(text.startsWith(copy.objective.solved)).toBe(supported);
      }),
      { numRuns: NUM_RUNS },
    );
  }, 60_000);
});

function isSolved(state: UiState): boolean {
  return effectiveResult(state)?.result.verdict === 'supported';
}
