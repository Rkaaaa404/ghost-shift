import { render } from '@testing-library/react';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { WITNESSES } from '../../engine';
import type { EvidenceLedger, Witness } from '../../sim';
import { BOUNDARY_CURSORS, WINDOW_END_T } from '../constants';
import { deriveSceneViewModel } from '../scene-model';
import {
  OBSERVE,
  caseDataFor,
  readyState,
} from '../test-support/arbitraries';
import { collectDomTokens } from '../test-support/dom-tokens';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { checkedWitnesses } from '../state/selectors';
import type { TestimonyRecord } from '../state/state';
import { Backdrop } from './Backdrop';

/**
 * P9: the Backdrop is cursor-bounded and shows no case data (4.7, 20.6).
 * Rendered from the full-ledger model and from the truncated-ledger model it
 * is identical, it is the same at every Cursor for one selected witness, one
 * state of the two lamps and one set of Witness_Markers (Should 29.2: lights
 * out from 605, beacon from 380), and it holds no evidence ID, no time and no
 * digit. A reply after the Cursor draws no marker (gameplay-clarity 3.4).
 */

const full = defaultLedger();

type Branch = 'boundary' | 'random';
type ReplyBranch = 'none' | 'early' | 'late' | 'mixed';
type Replies = readonly (readonly [Witness, number])[];
interface Case {
  branch: Branch;
  c: number;
  selected: Witness | null;
  replyBranch: ReplyBranch;
  replies: Replies;
}

const selectedArb = fc.constantFrom<Witness | null>(...WITNESSES, null);
const witnessArb = fc.constantFrom(...WITNESSES);

/** Each Cursor branch has its own arbitrary; the weights give each half of the runs. */
const boundaryArb = fc.record({
  branch: fc.constant<Branch>('boundary'),
  c: fc.constantFrom(...BOUNDARY_CURSORS),
  selected: selectedArb,
});
const randomArb = fc.record({
  branch: fc.constant<Branch>('random'),
  c: fc.integer({ min: 0, max: WINDOW_END_T }),
  selected: selectedArb,
});

/** Replies for one Cursor: none, all at or before it, all after it, or both. */
function repliesFor(
  c: number,
): fc.Arbitrary<{ replyBranch: ReplyBranch; replies: Replies }> {
  const none = fc.constant<{ replyBranch: ReplyBranch; replies: Replies }>({
    replyBranch: 'none',
    replies: [],
  });
  const early = fc
    .array(fc.tuple(witnessArb, fc.integer({ min: 0, max: c })), {
      minLength: 1,
      maxLength: 4,
    })
    .map((replies) => ({ replyBranch: 'early' as const, replies }));
  // A later reply needs a Cursor before the window end.
  if (c >= WINDOW_END_T) return fc.oneof(none, early);
  const late = fc
    .array(
      fc.tuple(witnessArb, fc.integer({ min: c + 1, max: WINDOW_END_T })),
      { minLength: 1, maxLength: 4 },
    )
    .map((replies) => ({ replyBranch: 'late' as const, replies }));
  const mixed = fc
    .tuple(early, late)
    .map(([e, l]) => ({
      replyBranch: 'mixed' as const,
      replies: [...e.replies, ...l.replies],
    }));
  return fc.oneof(
    { weight: 1, arbitrary: none },
    { weight: 1, arbitrary: early },
    { weight: 1, arbitrary: late },
    { weight: 1, arbitrary: mixed },
  );
}

const caseArb: fc.Arbitrary<Case> = fc
  .oneof(
    { weight: 1, arbitrary: boundaryArb },
    { weight: 1, arbitrary: randomArb },
  )
  .chain((base) =>
    repliesFor(base.c).map((r): Case => ({ ...base, ...r })),
  );

function records(replies: Replies): TestimonyRecord[] {
  return replies.map(([witness, cursor], i) => ({
    seq: i + 1,
    witness,
    cursor,
    question: OBSERVE,
    body: { kind: 'no-answer' },
  }));
}

function markup(
  ledger: EvidenceLedger,
  c: number,
  selected: Witness | null,
  testimony: readonly TestimonyRecord[],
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
  const checked = checkedWitnesses(
    readyState(caseDataFor(full), { cursor: c, testimony }),
  );
  const out = render(
    <Backdrop
      model={{ ...model, checked }}
      onSelectWitness={() => undefined}
    />,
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
    // useId numbers each mount, so two identical renders differ only in these ids.
    html: out.container.outerHTML.replace(/_r_[0-9a-zA-Z]+_/g, '_r_'),
    text: out.container.textContent ?? '',
    lamps: `lights=${model.lightsOn} beacon=${model.beaconOn}`,
    container: out.container,
    unmount: out.unmount,
  };
}

/** The witnesses whose markers are drawn checked. */
function checkedMarkers(container: HTMLElement): string {
  return [...container.querySelectorAll('[data-checked="true"]')]
    .map((e) => e.getAttribute('data-gs-witness') ?? '')
    .sort()
    .join(',');
}

describe('P9: the Backdrop shows nothing after the Cursor', () => {
  it('renders the same from the truncated ledger and holds no ID, time or digit', () => {
    const seen: Record<Branch, number> = { boundary: 0, random: 0 };
    const replySeen: Record<ReplyBranch, number> = {
      none: 0,
      early: 0,
      late: 0,
      mixed: 0,
    };
    // One reference per selected witness, state of the lamps and set of markers.
    const reference = new Map<string, string>();
    const lampStates = new Map<string, number>();
    fc.assert(
      fc.property(caseArb, ({ branch, c, selected, replyBranch, replies }) => {
        seen[branch] += 1;
        replySeen[replyBranch] += 1;
        const visible = replies.filter(([, t]) => t <= c);
        const a = markup(full, c, selected, records(replies));
        const b = markup(truncated(full, c), c, selected, records(visible));
        try {
          expect(b.html, `cursor ${c}`).toBe(a.html);
          const tokens = collectDomTokens(a.container);
          expect([...tokens.ids], `cursor ${c}`).toEqual([]);
          expect([...tokens.times], `cursor ${c}`).toEqual([]);
          expect(a.text, `cursor ${c}`).not.toMatch(/\d/);
          const expectedChecked = [...new Set(visible.map(([w]) => w))]
            .sort()
            .join(',');
          expect(checkedMarkers(a.container), `cursor ${c}`).toBe(
            expectedChecked,
          );
          const key = `selected=${selected} ${a.lamps} checked=${expectedChecked}`;
          lampStates.set(a.lamps, (lampStates.get(a.lamps) ?? 0) + 1);
          const first = reference.get(key);
          if (first === undefined) reference.set(key, a.html);
          else expect(a.html, `cursor ${c}`).toBe(first);
        } finally {
          a.unmount();
          b.unmount();
        }
      }),
      {
        numRuns: 200,
        examples: BOUNDARY_CURSORS.map(
          (c) =>
            [
              {
                branch: 'boundary',
                c,
                selected: 'belt',
                replyBranch: 'none',
                replies: [],
              },
            ] as [Case],
        ),
      },
    );
    // Each Cursor branch gets about 100 of the 200 runs by weight (the guard is 40).
    expect(seen.boundary).toBeGreaterThan(40);
    expect(seen.random).toBeGreaterThan(40);
    // Each reply branch gets about 50 runs (the guard is 20), so the marker checks are not vacuous.
    for (const [branch, n] of Object.entries(replySeen)) {
      expect(n, `reply branch ${branch}`).toBeGreaterThan(20);
    }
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
    const dark = markup(full, 700, 'belt', []);
    const lit = markup(full, 400, 'belt', []);
    const early = markup(full, 100, 'belt', []);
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
    const a = markup(full, 660, 'belt', []);
    const b = markup(full, 660, 'drive', []);
    try {
      expect(a.html).not.toBe(b.html);
    } finally {
      a.unmount();
      b.unmount();
    }
  });

  it('does change with a reply at or before the Cursor, so the marker equality is not vacuous', () => {
    const none = markup(full, 660, 'belt', []);
    const replied = markup(full, 660, 'belt', records([['stator', 380]]));
    try {
      expect(none.html).not.toBe(replied.html);
      expect(checkedMarkers(replied.container)).toBe('stator');
    } finally {
      none.unmount();
      replied.unmount();
    }
  });
});
