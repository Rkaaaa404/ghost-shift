import { render } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { CaseDataContext, DispatchContext } from '../state/context';
import { caseDataFor } from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { AlarmLog } from './AlarmLog';
import { StatusPanel } from './StatusPanel';

const full = caseDataFor();

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);

function renderBoth(data: typeof full, c: number) {
  const out = render(
    <DispatchContext.Provider value={() => undefined}>
      <CaseDataContext.Provider value={data}>
        <AlarmLog cursor={c} index={data.index} />
        <StatusPanel cursor={c} index={data.index} />
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  return { html: out.container.outerHTML, unmount: out.unmount };
}

describe('P11: alarm log and status no-future', () => {
  it('renders the same from the truncated ledger and names no later entry', () => {
    const later = (c: number): string[] =>
      full.ledger.entries
        .filter((e) => e.t > c && e.kind !== 'sample' && e.kind !== 'trend')
        .map((e) => e.id);
    fc.assert(
      fc.property(cursorArb, (c) => {
        const cut = caseDataFor(truncated(defaultLedger(), c));
        const a = renderBoth(full, c);
        const b = renderBoth(cut, c);
        try {
          expect(b.html).toBe(a.html);
          for (const id of later(c)) expect(a.html).not.toContain(id);
          const sts = full.index.sampleAt('STS', c);
          for (const s of full.ledger.entries) {
            if (s.kind === 'sample' && s.code === 'STS' && s.t > c) {
              expect(a.html).not.toContain(s.id);
            }
          }
          expect(sts?.t).toBe(c);
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      { numRuns: 100, examples: BOUNDARY_CURSORS.map((c) => [c] as [number]) },
    );
  }, 60_000);
});
