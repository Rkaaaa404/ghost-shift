import { render } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { toHex } from '../../sim';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { CaseDataContext, DispatchContext } from '../state/context';
import { caseDataFor } from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { POLL_SIGNALS, decodePoll } from './wire-fields';
import { WireTapPanel } from './WireTapPanel';

const full = caseDataFor();

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);

function renderTap(data: typeof full, c: number) {
  const out = render(
    <DispatchContext.Provider value={() => undefined}>
      <CaseDataContext.Provider value={data}>
        <WireTapPanel cursor={c} index={data.index} />
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  return { html: out.container.outerHTML, unmount: out.unmount };
}

describe('P10: wire-tap consistency and no-future', () => {
  it('decodes to the raw values of the five samples at t = c', () => {
    fc.assert(
      fc.property(cursorArb, (c) => {
        const record = full.index.pollAt(c);
        expect(record?.t).toBe(c);
        if (record === undefined) return;
        const decoded = decodePoll(record);
        expect(decoded.ok).toBe(true);
        if (!decoded.ok) return;
        POLL_SIGNALS.forEach((code, i) => {
          expect(decoded.rows[i]?.raw).toBe(full.index.sampleAt(code, c)?.raw);
        });
      }),
      { numRuns: 100, examples: BOUNDARY_CURSORS.map((c) => [c] as [number]) },
    );
  }, 60_000);

  it('shows only the poll at the cursor, and renders the same from the truncated ledger', () => {
    fc.assert(
      fc.property(cursorArb, (c) => {
        const cut = caseDataFor(truncated(defaultLedger(), c));
        const a = renderTap(full, c);
        const b = renderTap(cut, c);
        try {
          expect(b.html).toBe(a.html);
          const values = (t: number): string =>
            toHex(
              full.index.pollAt(t)?.response.subarray(9, 19) ??
                new Uint8Array(),
            );
          expect(a.html).toContain(values(c));
          const later = c + 1 <= WINDOW_END_T ? values(c + 1) : null;
          if (later !== null && later !== values(c)) {
            expect(a.html).not.toContain(later);
          }
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      { numRuns: 100 },
    );
  }, 60_000);
});
