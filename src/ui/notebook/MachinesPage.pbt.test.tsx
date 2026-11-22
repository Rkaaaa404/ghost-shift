import { render } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { CaseDataContext, DispatchContext } from '../state/context';
import { caseDataFor } from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { MachinesPage } from './MachinesPage';

/** P4: the Machines page shows nothing after the Cursor (9.10, 20.6). */

const full = caseDataFor();

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);

/** Each Under_The_Hood state has its own weighted arbitrary. */
const hoodArb: fc.Arbitrary<boolean> = fc.oneof(
  { weight: 1, arbitrary: fc.constant(true) },
  { weight: 1, arbitrary: fc.constant(false) },
);

function renderPage(data: typeof full, c: number, hood: boolean) {
  const out = render(
    <DispatchContext.Provider value={() => undefined}>
      <CaseDataContext.Provider value={data}>
        <MachinesPage
          cursor={c}
          index={data.index}
          underTheHood={hood}
          onAsk={() => undefined}
        />
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  return {
    html: out.container.outerHTML.replace(/_r_[0-9a-z]+_/g, 'ID'),
    unmount: out.unmount,
  };
}

describe('P4: machines page no-future', () => {
  it('renders the same from the truncated ledger and names no later entry', () => {
    const seen = { open: 0, closed: 0 };
    fc.assert(
      fc.property(cursorArb, hoodArb, (c, hood) => {
        seen[hood ? 'open' : 'closed'] += 1;
        const cut = caseDataFor(truncated(defaultLedger(), c));
        const a = renderPage(full, c, hood);
        const b = renderPage(cut, c, hood);
        try {
          expect(b.html).toBe(a.html);
          for (const e of full.ledger.entries) {
            if (e.t > c) expect(a.html).not.toContain(e.id);
          }
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      {
        numRuns: 100,
        examples: BOUNDARY_CURSORS.map((c) => [c, true] as [number, boolean]),
      },
    );
    expect(seen.open).toBeGreaterThan(10);
    expect(seen.closed).toBeGreaterThan(10);
  }, 60_000);
});
