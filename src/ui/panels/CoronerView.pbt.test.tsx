import { cleanup, render } from '@testing-library/react';
import fc from 'fast-check';
import { createRef } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';
import { check, reveal, wallClock } from '../../engine';
import type { CoronerReport, Narration } from '../../engine';
import { copy } from '../copy';
import type { CaseData } from '../data/load-case';
import { CaseDataContext, DispatchContext } from '../state/context';
import type { UiState } from '../state/state';
import {
  caseDataFor,
  narrationPool,
  resultBranchesArb,
  runSteps,
} from '../test-support/arbitraries';
import type { StepContext } from '../test-support/arbitraries';
import { truncated } from '../test-support/ledgers';
import { CoronerView } from './CoronerView';

const data = caseDataFor();
let ctx: StepContext;

beforeAll(async () => {
  const pool: readonly Narration[] = await narrationPool(data);
  ctx = { data, pool };
});

const noop = (): void => undefined;

function renderCoroner(state: UiState, caseData: CaseData): HTMLElement {
  const { container } = render(
    <DispatchContext.Provider value={noop}>
      <CaseDataContext.Provider value={caseData}>
        <CoronerView state={state} headingRef={createRef()} />
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  return container;
}

/** Every step label the checker can write, from a supported and a revealed report. */
function allStepLabels(): string[] {
  const labels = new Set<string>();
  const add = (r: CoronerReport | undefined): void => {
    for (const s of r?.steps ?? []) labels.add(s.label);
  };
  const supported = check(data.ledger, {
    hypothesis: 'H3-jam',
    pins: ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'],
    cursor: 900,
  });
  if (supported.ok) add(supported.value.report);
  const contradicted = check(data.ledger, {
    hypothesis: 'H1-motor-thermal',
    pins: [],
    cursor: 900,
  });
  if (contradicted.ok) {
    const r = reveal(data.ledger, contradicted.value, 900);
    if (r.ok) add(r.value);
  }
  return [...labels];
}

describe('CoronerView properties', () => {
  it('P8 report gating and no future in the DOM', () => {
    const labels = allStepLabels();
    expect(labels.length).toBeGreaterThan(2);
    let shown = 0;
    let hidden = 0;
    fc.assert(
      fc.property(resultBranchesArb({ reveal: true }), (steps) => {
        const state = runSteps(steps, ctx).at(-1)?.after;
        if (state === undefined) return;
        const c = state.cursor;
        const html = renderCoroner(state, data).outerHTML;
        const text = document.body.textContent ?? '';
        cleanup();

        const current = state.current;
        const report =
          current === null
            ? null
            : state.revealed !== null && state.revealed.forSeq === current.seq
              ? state.revealed.report
              : current.result.verdict === 'supported'
                ? (current.result.report ?? null)
                : null;
        const allowed = report !== null && c >= report.cursor;
        const anyLabel = labels.some((l) => text.includes(l));
        expect(anyLabel).toBe(allowed && report.steps.length > 0);
        if (allowed) shown += 1;

        if (report !== null && report.cursor > c) {
          hidden += 1;
          expect(text).toBe(copy.reportHidden(wallClock(report.cursor)));
        }
        if (report === null) expect(text).toBe('');

        const cut = caseDataFor(truncated(data.ledger, c));
        const part = renderCoroner(
          { ...state, load: { status: 'ready', data: cut } },
          cut,
        ).outerHTML;
        cleanup();
        expect(part).toBe(html);
      }),
      { numRuns: 100 },
    );
    expect(shown).toBeGreaterThan(0);
    expect(hidden).toBeGreaterThan(0);
  }, 60_000);
});
