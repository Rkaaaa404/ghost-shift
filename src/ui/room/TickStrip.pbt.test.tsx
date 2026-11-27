import { render } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { CaseDataContext, DispatchContext } from '../state/context';
import { caseDataFor } from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { TickStrip } from './TickStrip';

/** P3: the Tick_Strip shows nothing after the Cursor (7.2, 7.6, 20.6). */

const full = caseDataFor();

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);

function renderStrip(data: typeof full, c: number) {
  const out = render(
    <DispatchContext.Provider value={() => undefined}>
      <CaseDataContext.Provider value={data}>
        <TickStrip cursor={c} index={data.index} />
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  return { html: out.container.outerHTML, unmount: out.unmount };
}

describe('P3: tick strip no-future', () => {
  it('renders the same from the truncated ledger and names no later entry', () => {
    const later = (c: number): string[] =>
      full.ledger.entries
        .filter((e) => e.t > c && e.kind !== 'sample' && e.kind !== 'trend')
        .map((e) => e.id);
    // Vacuity guard: the runs include cursors that show an alarm.
    let withAlarm = 0;
    fc.assert(
      fc.property(cursorArb, (c) => {
        const cut = caseDataFor(truncated(defaultLedger(), c));
        const a = renderStrip(full, c);
        const b = renderStrip(cut, c);
        try {
          expect(b.html).toBe(a.html);
          for (const id of later(c)) {
            expect(a.html).not.toContain(id);
            expect(a.html).not.toContain(id.replace(/^EV-/, ''));
          }
          if (full.index.alarmsUpTo(c).length > 0) withAlarm += 1;
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      { numRuns: 100, examples: BOUNDARY_CURSORS.map((c) => [c] as [number]) },
    );
    expect(withAlarm).toBeGreaterThan(20);
  }, 60_000);
});
