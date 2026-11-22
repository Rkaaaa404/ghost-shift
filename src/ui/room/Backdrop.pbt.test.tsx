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
 * is identical, it is the same at every Cursor for one selected witness and
 * one state of the two lamps (Should 29.2: lights out from 605, beacon from
 * 380), and it holds no evidence ID, no time and no digit.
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
): {
  html: string;
  text: string;
  lamps: string;
  container: HTMLElement;
  unmount: () => void;
} {
  const model = deriveSceneViewModel(ledger, c, {
    phase: 'investigation',
    reducedMotion: false,
    selectedWitness: selected,
  });
  const out = render(
    <Backdrop model={model} onSelectWitness={() => undefined} />,
  );
  const lights = out.container.querySelector('.gs-backdrop-lights');
  // What the model says, against what the drawing shows (Should 29.2).
  expect(lights?.getAttribute('data-lights')).toBe(
    model.lightsOn ? 'on' : 'off',
  );
  expect(lights?.getAttribute('data-beacon')).toBe(
    model.beaconOn ? 'on' : 'off',
  );
  expect(
    (lights?.querySelector('.gs-shed-dim') ?? null) === null,
    'shade drawn exactly while the lights are out',
  ).toBe(model.lightsOn);
  expect(
    lights?.querySelectorAll('.gs-shed-ray').length,
    'rays drawn exactly while the beacon is lit',
  ).toBe(model.beaconOn ? 5 : 0);
  return {
    html: out.container.outerHTML,
    text: out.container.textContent ?? '',
    lamps: `lights=${model.lightsOn} beacon=${model.beaconOn}`,
    container: out.container,
    unmount: out.unmount,
  };
}

describe('P9: the Backdrop shows nothing after the Cursor', () => {
  it('renders the same from the truncated ledger and holds no ID, time or digit', () => {
    const seen: Record<Branch, number> = { boundary: 0, random: 0 };
    // One reference per selected witness and state of the lamps.
    const reference = new Map<string, string>();
    const lampStates = new Map<string, number>();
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
            const key = `selected=${selected} ${a.lamps}`;
            lampStates.set(a.lamps, (lampStates.get(a.lamps) ?? 0) + 1);
            const first = reference.get(key);
            if (first === undefined) reference.set(key, a.html);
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
    // Every lamp state the case reaches was drawn, so the lamp checks are not vacuous.
    expect([...lampStates.keys()].sort()).toEqual([
      'lights=false beacon=true',
      'lights=true beacon=false',
      'lights=true beacon=true',
    ]);
    for (const [state, n] of lampStates) {
      expect(n, state).toBeGreaterThan(15);
    }
  }, 60_000);

  it('does change with each lamp, so the lamp equality is not vacuous', () => {
    const dark = markup(full, 700, 'belt');
    const lit = markup(full, 400, 'belt');
    const early = markup(full, 100, 'belt');
    try {
      expect(dark.html).not.toBe(lit.html);
      expect(lit.html).not.toBe(early.html);
      expect(dark.html).not.toBe(early.html);
    } finally {
      dark.unmount();
      lit.unmount();
      early.unmount();
    }
  });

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
