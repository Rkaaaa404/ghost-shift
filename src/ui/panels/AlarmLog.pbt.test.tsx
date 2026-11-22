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

type Mode = 'table' | 'printout';

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);

/** Each render mode has its own weighted arbitrary (investigation-room 8.2). */
const modeArb: fc.Arbitrary<Mode> = fc.oneof(
  { weight: 1, arbitrary: fc.constant<Mode>('table') },
  { weight: 1, arbitrary: fc.constant<Mode>('printout') },
);

function renderBoth(data: typeof full, c: number, mode: Mode) {
  const out = render(
    <DispatchContext.Provider value={() => undefined}>
      <CaseDataContext.Provider value={data}>
        <AlarmLog cursor={c} index={data.index} variant={mode} />
        <StatusPanel cursor={c} index={data.index} />
      </CaseDataContext.Provider>
    </DispatchContext.Provider>,
  );
  return {
    html: out.container.outerHTML,
    printouts: out.container.querySelectorAll('.gs-printout').length,
    tables: out.container.querySelectorAll('table.gs-log').length,
    unmount: out.unmount,
  };
}

describe('P11: alarm log and status no-future', () => {
  it('renders the same from the truncated ledger and names no later entry, in both modes', () => {
    const later = (c: number): string[] =>
      full.ledger.entries
        .filter((e) => e.t > c && e.kind !== 'sample' && e.kind !== 'trend')
        .map((e) => e.id);
    const seen = { table: 0, printout: 0 };
    fc.assert(
      fc.property(cursorArb, modeArb, (c, mode) => {
        seen[mode] += 1;
        const cut = caseDataFor(truncated(defaultLedger(), c));
        const a = renderBoth(full, c, mode);
        const b = renderBoth(cut, c, mode);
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
          // The mode drawn is the mode rendered: one slip per visible row, or the table.
          const rows = full.index.logRowsUpTo(c).length;
          if (mode === 'printout') {
            expect(a.printouts).toBe(rows);
            expect(a.tables).toBe(0);
          } else {
            expect(a.printouts).toBe(0);
            expect(a.tables).toBe(rows === 0 ? 0 : 1);
          }
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      {
        numRuns: 100,
        examples: BOUNDARY_CURSORS.flatMap((c) => [
          [c, 'table'] as [number, Mode],
          [c, 'printout'] as [number, Mode],
        ]),
      },
    );
    expect(seen.table).toBeGreaterThan(10);
    expect(seen.printout).toBeGreaterThan(10);
  }, 60_000);
});
