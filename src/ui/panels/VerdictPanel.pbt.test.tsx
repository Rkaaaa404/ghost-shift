import { cleanup, render } from '@testing-library/react';
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { check, wallClock } from '../../engine';
import type { Narration } from '../../engine';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import { CaseDataContext, DispatchContext } from '../state/context';
import { visiblePins } from '../state/selectors';
import type { UiState } from '../state/state';
import {
  caseDataFor,
  narrationPool,
  resultBranchesArb,
  runSteps,
  stepsArb,
} from '../test-support/arbitraries';
import type { Step, StepContext } from '../test-support/arbitraries';
import { truncated } from '../test-support/ledgers';
import { VerdictPanel } from './VerdictPanel';
import { HINT_TEXT } from './verdict-copy';

const data = caseDataFor();
let ctx: StepContext;

beforeAll(async () => {
  const pool: readonly Narration[] = await narrationPool(data);
  ctx = { data, pool };
});

const noop = (): void => undefined;

function renderVerdict(state: UiState, caseData: CaseData): HTMLElement {
  const { container } = render(
    <DispatchContext.Provider value={noop}>
      <CaseDataContext.Provider value={caseData}>
        <VerdictPanel state={state} pins={visiblePins(state, caseData.index)} />
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  return container;
}

const ID_PATTERN = /EV-[A-Z]+(?:-[A-Z0-9]+)+/g;

function finalState(steps: readonly Step[]): UiState | undefined {
  return runSteps(steps, ctx).at(-1)?.after;
}

const accuseStepArb = fc
  .nat(1_000_000)
  .map((pick): Step => ({ kind: 'accuse', pick }));

describe('VerdictPanel properties', () => {
  it('P6 checker decides: the stored result is check() and the panel renders exactly it', () => {
    fc.assert(
      fc.property(stepsArb(25), accuseStepArb, (steps, last) => {
        const trace = runSteps([...steps, last], ctx);
        const entry = [...trace]
          .reverse()
          .find((e) => e.action.type === 'accused');
        expect(entry).toBeDefined();
        if (entry === undefined) return;
        const before = entry.before;
        const hypothesis = before.selectedHypothesis;
        expect(hypothesis).not.toBeNull();
        const expected = check(data.ledger, {
          hypothesis: hypothesis as string,
          pins: visiblePins(before, data.index),
          cursor: before.cursor,
        });
        expect(expected.ok).toBe(true);
        if (!expected.ok) return;
        const state = entry.after;
        expect(state.current?.result).toEqual(expected.value);

        const result = expected.value;
        const container = renderVerdict(state, data);
        try {
          const text = container.textContent ?? '';
          expect(text).toContain(copy.verdict.word[result.verdict]);
          for (const other of [
            'supported',
            'contradicted',
            'insufficient',
          ] as const) {
            if (other === result.verdict) continue;
            expect(text).not.toContain(copy.verdict.word[other]);
          }
          const listed = [
            ...container.querySelectorAll<HTMLButtonElement>(
              '.gs-evidence-list .gs-evidence-link',
            ),
          ].map((b) => b.textContent);
          if (result.verdict === 'contradicted') {
            expect(listed).toEqual([...result.contradictingIds]);
          } else {
            // Hints are collapsed after a new accusation, so no candidate is listed.
            expect(listed).toEqual([]);
          }
          const shownHints = Object.entries(HINT_TEXT)
            .filter(([, t]) => text.includes(t))
            .map(([condition]) => condition);
          const expectedHints =
            result.verdict === 'insufficient' && result.hypothesis === 'H3-jam'
              ? result.missingEvidence.map((m) => m.condition)
              : [];
          expect(shownHints).toEqual(expectedHints);
        } finally {
          cleanup();
        }
      }),
      { numRuns: 100 },
    );
  }, 60_000);

  it('P7 no future: the render equals the truncated-ledger render and names nothing later', () => {
    let shown = 0;
    let hidden = 0;
    fc.assert(
      fc.property(resultBranchesArb({ reveal: false }), (steps) => {
        const state = finalState(steps);
        if (state === undefined) return;
        const c = state.cursor;
        const full = renderVerdict(state, data).outerHTML;
        cleanup();
        const cut = caseDataFor(truncated(data.ledger, c));
        const part = renderVerdict(
          { ...state, load: { status: 'ready', data: cut } },
          cut,
        ).outerHTML;
        cleanup();
        expect(part).toBe(full);

        for (const id of full.match(ID_PATTERN) ?? []) {
          const t = data.index.tOf(id);
          expect(t, id).toBeDefined();
          expect(t as number).toBeLessThanOrEqual(c);
        }
        const current = state.current;
        if (current !== null) {
          if (current.result.cursor > c) hidden += 1;
          else shown += 1;
        }
        if (
          current !== null &&
          current.result.cursor > c &&
          state.checkerError === null
        ) {
          const container = renderVerdict(state, data);
          expect(container.textContent).toBe(
            copy.verdictHidden(wallClock(current.result.cursor)),
          );
          cleanup();
        }
      }),
      { numRuns: 100 },
    );
    expect(shown).toBeGreaterThan(0);
    expect(hidden).toBeGreaterThan(0);
  }, 60_000);
});
