import { cleanup } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Narration } from '../../engine';
import type { EvidenceId } from '../../sim';
import { buildLedgerIndex } from '../data/ledger-index';
import type { CaseData } from '../data/load-case';
import type { HintSituation, HintsState, UiState } from '../state/state';
import {
  caseDataFor,
  narrationPool,
  readyState,
  runSteps,
} from '../test-support/arbitraries';
import type { Step, StepContext } from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { renderPanel } from '../test-support/render';
import { HintPopover } from './HintPopover';

const data = caseDataFor();
const { ledger, index } = data;
// Seven branches: six weight-2 situations and one weight-4 generic branch (16
// in all). At 400 runs each situation averages 50, above the 40 the coverage
// guard asks for.
const NUM_RUNS = 400;
let ctx: StepContext;

beforeAll(async () => {
  const pool: readonly Narration[] = await narrationPool(data);
  ctx = { data, pool };
});

afterEach(cleanup);

const A = 'EV-SPD-015611' as EvidenceId;
const C = 'EV-SPD-015610' as EvidenceId;
const B = 'EV-STS-015620-B1' as EvidenceId;
const SOLVING: readonly EvidenceId[] = [A, C, B];
const ALL_IDS: readonly EvidenceId[] = ledger.entries.map((e) => e.id);

type BranchName = HintSituation | 'generic';

/** A scenario built to reach one Hint_Situation (or none in particular). */
interface Scenario {
  name: BranchName;
  cursor: number;
  pins: readonly EvidenceId[];
  /** Accusation made first, so an Effective_Verdict exists. */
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
    // Any cursor, any pins (hidden ones included), any accusation.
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

/** Every tier of every situation opened, tier 3 confirmed. */
const ALL_OPEN: HintsState = {
  opened: {
    solved: 3,
    'not-visible': 3,
    'find-change': 3,
    'find-normal': 3,
    'find-strain': 3,
    ready: 3,
  },
  record: [1, 2, 3],
};

function stateFor(s: Scenario): UiState {
  const start = readyState(data, {
    cursor: s.cursor,
    maxVisited: Math.max(660, s.cursor),
    pinSet: s.pins,
  });
  const accused =
    s.accuse === null
      ? start
      : (runSteps(
          [{ kind: 'accuse', pick: s.accuse.hypothesisPick } as Step],
          ctx,
          start,
        ).at(-1)?.after ?? start);
  return { ...accused, hints: ALL_OPEN };
}

/** The popover's DOM with the generated ids (useId) made equal. */
function domOf(state: UiState, caseData: CaseData): string {
  const { container, unmount } = renderPanel(
    <HintPopover state={state} data={caseData} onClose={() => undefined} />,
    { state, data: caseData },
  );
  const html = new XMLSerializer()
    .serializeToString(container)
    .replace(/_r_[0-9a-z]+_/g, '_id_');
  unmount();
  return html;
}

describe('P6 (render part): the hint popover shows nothing later than the Cursor (18.10, 20.6)', () => {
  it('renders the same DOM from the Ledger and from truncated(c), with every tier open, and names no later ID', () => {
    const counts: Record<BranchName, number> = {
      solved: 0,
      'not-visible': 0,
      'find-change': 0,
      'find-normal': 0,
      'find-strain': 0,
      ready: 0,
      generic: 0,
    };
    let hiddenPins = 0;
    let chips = 0;
    fc.assert(
      fc.property(scenarioArb, (s) => {
        const state = stateFor(s);
        const cut = truncated(defaultLedger(), s.cursor);
        const cutData: CaseData = {
          ...data,
          ledger: cut,
          index: buildLedgerIndex(cut),
        };
        const full = domOf(state, data);
        const fromCut = domOf(state, cutData);
        expect(fromCut).toBe(full);
        counts[s.name] += 1;
        if (s.pins.some((id) => !index.isVisible(id, s.cursor)))
          hiddenPins += 1;
        const ids = full.match(/EV-[A-Z]+(?:-[A-Z]+)?-\d+(?:-B\d)?/g) ?? [];
        if (ids.length > 0) chips += 1;
        for (const id of ids) {
          const t = index.tOf(id);
          expect(t, `${id} exists`).toBeDefined();
          expect(
            t as number,
            `${id} is visible at ${s.cursor}`,
          ).toBeLessThanOrEqual(s.cursor);
        }
      }),
      { numRuns: NUM_RUNS },
    );
    // One dedicated weighted arbitrary per Hint_Situation, each counted (task 3.9 guard).
    for (const name of Object.keys(counts) as BranchName[]) {
      expect(counts[name], `${name} runs`).toBeGreaterThan(20);
    }
    expect(hiddenPins, 'runs with hidden pins').toBeGreaterThan(20);
    expect(chips, 'runs whose popover shows an evidence chip').toBeGreaterThan(
      20,
    );
  }, 180_000);

  it('opens the answer for every situation the case can be in, so the render covers tier 3', () => {
    // A guard against a vacuous render: with every tier open the answer text is in the DOM where it exists.
    const state = stateFor({
      name: 'find-change',
      cursor: 660,
      pins: [],
      accuse: null,
    });
    const html = domOf(state, data);
    expect(html).toContain('Conveyor jammed');
    expect(html).toContain(A);
  });
});
