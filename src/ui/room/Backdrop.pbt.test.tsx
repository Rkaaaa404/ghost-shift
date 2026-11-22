import { render } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { WITNESSES } from '../../engine';
import type { EvidenceLedger, Witness } from '../../sim';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { deriveSceneViewModel } from '../scene-model';
import { collectDomTokens } from '../test-support/dom-tokens';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { Backdrop } from './Backdrop';

/**
 * P9: the Backdrop is cursor-bounded and shows no case data (4.7, 20.6).
 * Rendered from the full-ledger model and from the truncated-ledger model it
 * is identical, it is the same at every Cursor for one selected witness, and
 * it holds no evidence ID, no time and no digit.
 */

const full = defaultLedger();

type Branch = 'boundary' | 'random';
interface Case {
  branch: Branch;
  c: number;
  selected: Witness | null;
}

const selectedArb = fc.constantFrom<Witness | null>(...WITNESSES, null);

/** Each Cursor branch has its own arbitrary; the weights give each half of the runs. */
const boundaryArb: fc.Arbitrary<Case> = fc.record({
  branch: fc.constant<Branch>('boundary'),
  c: fc.constantFrom(...BOUNDARY_CURSORS),
  selected: selectedArb,
});
const randomArb: fc.Arbitrary<Case> = fc.record({
  branch: fc.constant<Branch>('random'),
  c: fc.integer({ min: 0, max: WINDOW_END_T }),
  selected: selectedArb,
});

function markup(
  ledger: EvidenceLedger,
  c: number,
  selected: Witness | null,
): { html: string; text: string; container: HTMLElement; unmount: () => void } {
  const model = deriveSceneViewModel(ledger, c, {
    phase: 'investigation',
    reducedMotion: false,
    selectedWitness: selected,
  });
  const out = render(
    <Backdrop model={model} onSelectWitness={() => undefined} />,
  );
  return {
    html: out.container.outerHTML,
    text: out.container.textContent ?? '',
    container: out.container,
    unmount: out.unmount,
  };
}

describe('P9: the Backdrop shows nothing after the Cursor', () => {
  it('renders the same from the truncated ledger and holds no ID, time or digit', () => {
    const seen: Record<Branch, number> = { boundary: 0, random: 0 };
    const reference = new Map<Witness | null, string>();
    fc.assert(
      fc.property(
        fc.oneof(
          { weight: 1, arbitrary: boundaryArb },
          { weight: 1, arbitrary: randomArb },
        ),
        ({ branch, c, selected }) => {
          seen[branch] += 1;
          const a = markup(full, c, selected);
          const b = markup(truncated(full, c), c, selected);
          try {
            expect(b.html, `cursor ${c}`).toBe(a.html);
            const tokens = collectDomTokens(a.container);
            expect([...tokens.ids], `cursor ${c}`).toEqual([]);
            expect([...tokens.times], `cursor ${c}`).toEqual([]);
            expect(a.text, `cursor ${c}`).not.toMatch(/\d/);
            const first = reference.get(selected);
            if (first === undefined) reference.set(selected, a.html);
            else expect(a.html, `cursor ${c}`).toBe(first);
          } finally {
            a.unmount();
            b.unmount();
          }
        },
      ),
      {
        numRuns: 200,
        examples: BOUNDARY_CURSORS.map(
          (c) => [{ branch: 'boundary', c, selected: 'belt' }] as [Case],
        ),
      },
    );
    // Each branch gets about 100 of the 200 runs by weight (the guard is 40).
    expect(seen.boundary).toBeGreaterThan(40);
    expect(seen.random).toBeGreaterThan(40);
  }, 60_000);

  it('does change with the selected witness, so the equality is not vacuous', () => {
    const a = markup(full, 660, 'belt');
    const b = markup(full, 660, 'drive');
    try {
      expect(a.html).not.toBe(b.html);
    } finally {
      a.unmount();
      b.unmount();
    }
  });
});
