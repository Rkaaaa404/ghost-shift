import { within } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { WITNESSES } from '../../../engine';
import type { Witness } from '../../../sim';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../../constants';
import type { LedgerIndex } from '../../data/ledger-index';
import type { ChartCode } from '../../panels/charts/axes';
import { statusWordAt } from '../../panels/status-word';
import { caseDataFor, readyState } from '../../test-support/arbitraries';
import {
  collectDomTokens,
  futureOnlyTokens,
} from '../../test-support/dom-tokens';
import { defaultLedger, truncated } from '../../test-support/ledgers';
import { renderPanel } from '../../test-support/render';
import { MACHINE_WITNESS } from './MachineCard';
import { WitnessSheet } from './WitnessSheet';

/**
 * P-S2 and P-S3 for the Witness_Sheet (replaces the Machines P4). P-S2: the
 * sheet drawn from the full ledger equals the one drawn from the ledger
 * truncated at the Cursor, and no token of a later entry reaches the DOM.
 * P-S3: the Reading_Section holds the Pin count the cursor allows, and the
 * wire tap holds none. Each witness kind and each disclosure state has its own
 * weighted arbitrary, and the final test checks that each was reached.
 */

const full = caseDataFor(defaultLedger());
const NUM_RUNS = 100;
const FLOOR = 10;

const cursorArb = fc.oneof(
  fc.integer({ min: 0, max: WINDOW_END_T }),
  fc.constantFrom(...BOUNDARY_CURSORS),
);

type Kind = 'sensor' | 'logbook' | 'human';
const SENSOR_WITNESSES: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'bearing',
];
const HUMAN_WITNESSES: readonly Witness[] = ['day-shift', 'night-watch'];

const witnessArb: fc.Arbitrary<Witness> = fc.oneof(
  {
    weight: 1,
    arbitrary: fc.constantFrom(...SENSOR_WITNESSES),
  },
  { weight: 1, arbitrary: fc.constant<Witness>('logbook') },
  { weight: 1, arbitrary: fc.constantFrom(...HUMAN_WITNESSES) },
);

/** Each disclosure state has its own weighted arbitrary. */
const hoodArb: fc.Arbitrary<boolean> = fc.oneof(
  { weight: 1, arbitrary: fc.constant(true) },
  { weight: 1, arbitrary: fc.constant(false) },
);

function kindOf(w: Witness): Kind {
  if (SENSOR_WITNESSES.includes(w)) return 'sensor';
  if (w === 'logbook') return 'logbook';
  return 'human';
}

function sensorCodeOf(w: Witness): ChartCode | undefined {
  return (Object.keys(MACHINE_WITNESS) as ChartCode[]).find(
    (code) => MACHINE_WITNESS[code] === w,
  );
}

/** The Pin count the Cursor allows for one witness, from the index alone. */
function expectedPins(w: Witness, c: number, index: LedgerIndex): number {
  const code = sensorCodeOf(w);
  if (code !== undefined) return index.sampleAt(code, c) === undefined ? 0 : 1;
  if (w === 'logbook') return statusWordAt(index, c) === undefined ? 0 : 1;
  return index.notesUpTo(c).filter((note) => note.witness === w).length;
}

function renderSheet(data: typeof full, c: number, w: Witness, hood: boolean) {
  const state = readyState(data, {
    cursor: c,
    selectedWitness: w,
    witnessPanel: { open: true, underTheHood: hood, revealSeq: null },
  });
  const out = renderPanel(
    <WitnessSheet
      state={state}
      data={data}
      ask={() => undefined}
      onClose={() => undefined}
    />,
    { state, data },
  );
  return {
    html: out.container.outerHTML.replace(/_r_[0-9a-z]+_/g, 'ID'),
    container: out.container,
    unmount: out.unmount,
  };
}

const EXAMPLES: [number, Witness, boolean][] = BOUNDARY_CURSORS.flatMap(
  (c, i) => [
    [c, WITNESSES[i % WITNESSES.length] as Witness, true],
    [c, WITNESSES[(i + 3) % WITNESSES.length] as Witness, false],
  ],
);

describe('P-S2: witness sheet no-future (3.10, 11.1)', () => {
  it('renders the same from the truncated ledger and leaks no later token', () => {
    const seen: Record<Kind | 'open' | 'closed', number> = {
      sensor: 0,
      logbook: 0,
      human: 0,
      open: 0,
      closed: 0,
    };
    fc.assert(
      fc.property(cursorArb, witnessArb, hoodArb, (c, w, hood) => {
        seen[kindOf(w)] += 1;
        seen[hood ? 'open' : 'closed'] += 1;
        const cut = caseDataFor(truncated(defaultLedger(), c));
        const a = renderSheet(full, c, w, hood);
        const b = renderSheet(cut, c, w, hood);
        try {
          expect(b.html).toBe(a.html);
          const findings = futureOnlyTokens(
            collectDomTokens(a.container),
            full.ledger,
            c,
          );
          expect(findings).toEqual([]);
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      { numRuns: NUM_RUNS, examples: EXAMPLES },
    );
    for (const count of Object.values(seen)) {
      expect(count).toBeGreaterThan(FLOOR);
    }
  }, 180_000);
});

describe('P-S3: witness sheet pins (3.4)', () => {
  it('holds the Pin count the Cursor allows in the readings and none in the wire tap', () => {
    const seen: Record<Kind | 'open' | 'closed', number> = {
      sensor: 0,
      logbook: 0,
      human: 0,
      open: 0,
      closed: 0,
    };
    fc.assert(
      fc.property(cursorArb, witnessArb, hoodArb, (c, w, hood) => {
        seen[kindOf(w)] += 1;
        seen[hood ? 'open' : 'closed'] += 1;
        const view = renderSheet(full, c, w, hood);
        try {
          const readings = view.container.querySelector('.gs-readings');
          expect(readings).not.toBeNull();
          if (readings === null) return;
          const pins = within(readings as HTMLElement).queryAllByRole(
            'button',
            { name: /^(Pin|Unpin) / },
          );
          expect(pins).toHaveLength(expectedPins(w, c, full.index));
          const tap = view.container.querySelector('.gs-hood-body');
          if (hood) {
            expect(tap).not.toBeNull();
            expect(
              tap?.querySelectorAll('button[aria-label^="Pin "]'),
            ).toHaveLength(0);
          }
        } finally {
          view.unmount();
        }
      }),
      { numRuns: NUM_RUNS, examples: EXAMPLES },
    );
    for (const count of Object.values(seen)) {
      expect(count).toBeGreaterThan(FLOOR);
    }
  }, 180_000);
});
