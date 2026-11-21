import { render } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { CaseDataContext, DispatchContext } from '../state/context';
import { caseDataFor } from '../test-support/arbitraries';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { NotesPanel } from './NotesPanel';

const full = caseDataFor();

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);

function renderNotes(data: typeof full, c: number) {
  const out = render(
    <DispatchContext.Provider value={() => undefined}>
      <CaseDataContext.Provider value={data}>
        <NotesPanel cursor={c} index={data.index} />
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  return { html: out.container.outerHTML, unmount: out.unmount };
}

describe('P12: notes no-future', () => {
  it('renders the same from the truncated ledger and shows no later note', () => {
    const later = (c: number) =>
      full.ledger.entries.filter((e) => e.kind === 'note' && e.t > c);
    fc.assert(
      fc.property(cursorArb, (c) => {
        const cut = caseDataFor(truncated(defaultLedger(), c));
        const a = renderNotes(full, c);
        const b = renderNotes(cut, c);
        try {
          expect(b.html).toBe(a.html);
          for (const e of later(c)) {
            expect(a.html).not.toContain(e.id);
            if (e.kind === 'note') expect(a.html).not.toContain(e.text);
          }
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      { numRuns: 100, examples: BOUNDARY_CURSORS.map((c) => [c] as [number]) },
    );
  }, 60_000);
});
