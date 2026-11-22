import { describe, expect, it } from 'vitest';
import { check, wallClock } from '../../engine';
import type { EvidenceId } from '../../sim';
import { copy } from '../copy';
import { reducer } from '../state/reducer';
import type { UiState } from '../state/state';
import {
  applyActions,
  caseDataFor,
  readyState,
} from '../test-support/arbitraries';
import { CASE_1_ANSWER } from './hint-table';
import { chooseHint, hintInputFor, nextTier, openedTiers } from './hints';
import type { HintView } from './hints';

const data = caseDataFor();

const A = 'EV-SPD-015611';
const C = 'EV-SPD-015610';
const B = 'EV-STS-015620-B1';

const stateAt = (
  cursor: number,
  pinSet: readonly string[] = [],
  extra: Partial<UiState> = {},
): UiState =>
  readyState(data, {
    cursor,
    pinSet: pinSet as readonly EvidenceId[],
    ...extra,
  });

const viewOf = (state: UiState): HintView =>
  chooseHint(hintInputFor(state, data));

const allText = (view: HintView): string =>
  view.tiers
    .map((t) => [t.text, ...t.chips.map((c) => c.label)].join(' '))
    .join(' ');

describe('chooseHint (18.1 to 18.7, 18.11)', () => {
  it('at 300 with no pins nothing is visible, and no tier names a signal, a jam or a value', () => {
    const view = viewOf(stateAt(300));
    expect(view.situation).toBe('not-visible');
    expect(view.tiers.map((t) => t.tier)).toEqual([1, 2, 3]);
    const text = allText(view);
    expect(text).not.toMatch(/belt|speed|current|torque|jam|conveyor|\d{3,}/i);
    for (const t of view.tiers) expect(t.chips).toEqual([]);
    // Tier 2 and 3 point the player back to Known_End as a Player_Time.
    const known = wallClock(660);
    expect(view.tiers[1]?.text).toBe(
      `Not visible at this time. Return to ${known} and ask again.`,
    );
    expect(view.tiers[1]?.playerTime).toBe(known);
    expect(view.tiers[2]?.text).toBe(view.tiers[1]?.text);
    expect(view.tiers[0]?.playerTime).toBeUndefined();
  });

  it('at 660 with no pins the change is to be found, and tier 3 lists the candidates', () => {
    const state = stateAt(660);
    const view = viewOf(state);
    expect(view.situation).toBe('find-change');
    expect(view.tiers[0]?.text).toBe(copy.hints.tiers['find-change'][1]);
    expect(view.tiers[1]?.text).toBe(copy.hints.tiers['find-change'][2]);
    const tier3 = view.tiers[2];
    expect(tier3?.text).toBe(copy.hints.answerFind('Conveyor jammed'));
    const rows = tier3?.chips ?? [];
    // Story order: the slow belt (a), the last normal reading (c), the strain (b).
    expect(rows.map((r) => r.label)).toEqual([
      copy.hints.chipRows.a,
      copy.hints.chipRows.c,
      copy.hints.chipRows.b,
    ]);
    const result = check(data.ledger, {
      hypothesis: CASE_1_ANSWER,
      pins: [],
      cursor: 660,
    });
    if (!result.ok) throw new Error('check failed');
    const byCondition = new Map(
      result.value.missingEvidence.map((m) => [m.condition, m.candidateIds]),
    );
    expect(rows[0]?.ids).toEqual(byCondition.get('H3-a'));
    expect(rows[1]?.ids).toEqual(byCondition.get('H3-c'));
    expect(rows[2]?.ids).toEqual(byCondition.get('H3-b'));
    expect(rows[0]?.ids).toContain(A);
    expect(rows[1]?.ids).toContain(C);
    expect(rows[2]?.ids.length).toBeGreaterThan(0);
    expect(rows[2]?.ids.every((id) => id.startsWith('EV-'))).toBe(true);
  });

  it('the situation follows the first missing condition in story order a, c, b', () => {
    expect(viewOf(stateAt(660, [A])).situation).toBe('find-normal');
    expect(viewOf(stateAt(660, [A, C])).situation).toBe('find-strain');
    expect(viewOf(stateAt(660, [C])).situation).toBe('find-change');
    expect(viewOf(stateAt(660, [A, C, B])).situation).toBe('ready');
  });

  it('tier 3 says "Already pinned." for a condition the pins meet and lists no ids for it', () => {
    const view = viewOf(stateAt(660, [A]));
    const rows = view.tiers[2]?.chips ?? [];
    expect(rows[0]?.label).toBe(
      `${copy.hints.chipRows.a} ${copy.hints.alreadyPinned}`,
    );
    expect(rows[0]?.ids).toEqual([]);
    expect(rows[1]?.ids).toContain(C);
  });

  it('ready offers a nudge, a direction and an answer that adds no chips', () => {
    const view = viewOf(stateAt(660, [A, C, B]));
    expect(view.tiers.map((t) => t.text)).toEqual([
      copy.hints.tiers.ready[1],
      copy.hints.tiers.ready[2],
      copy.hints.answerReady('Conveyor jammed'),
    ]);
    expect(view.tiers.every((t) => t.chips.length === 0)).toBe(true);
  });

  it('is solved after a supported verdict, with only tier 1', () => {
    const solved = applyActions(
      stateAt(660, [A, C, B]),
      { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
      { type: 'accused' },
    );
    expect(solved.current?.result.verdict).toBe('supported');
    const view = viewOf(solved);
    expect(view.situation).toBe('solved');
    expect(view.tiers.map((t) => t.tier)).toEqual([1]);
    // After scrubbing before the verdict it is no longer the Effective_Verdict.
    expect(viewOf({ ...solved, cursor: 500 }).situation).not.toBe('solved');
  });

  it('a contradicted verdict does not make the case solved', () => {
    const wrong = applyActions(
      stateAt(660),
      { type: 'hypothesisSelected', hypothesis: 'H1-motor-thermal' },
      { type: 'accused' },
    );
    expect(viewOf(wrong).situation).toBe('find-change');
  });

  it('tiers 1 and 2 never name the answer, and tier 3 does only where a cause is known', () => {
    for (const cursor of [0, 300, 379, 380, 500, 660, 900]) {
      for (const pins of [[], [A], [A, C], [A, C, B]]) {
        const view = viewOf(stateAt(cursor, pins));
        for (const t of view.tiers) {
          const names = t.text.includes(copy.hyp[CASE_1_ANSWER]);
          if (t.tier < 3) expect(names, `${cursor} tier ${t.tier}`).toBe(false);
          if (names) {
            expect([
              'find-change',
              'find-normal',
              'find-strain',
              'ready',
            ]).toContain(view.situation);
          }
        }
      }
    }
  });

  it('shows only the opened tiers, and offers the next one', () => {
    const view = viewOf(stateAt(660));
    expect(openedTiers(view, {})).toEqual([]);
    expect(nextTier(view, {})).toBe(1);
    expect(openedTiers(view, { 'find-change': 2 }).map((t) => t.tier)).toEqual([
      1, 2,
    ]);
    expect(nextTier(view, { 'find-change': 2 })).toBe(3);
    expect(nextTier(view, { 'find-change': 3 })).toBeNull();
  });
});

describe('hint actions (18.1, 18.8, R10)', () => {
  it('opens tiers in order and records each one', () => {
    let s = stateAt(660);
    // Tier 2 first, and the answer first, are ignored.
    expect(reducer(s, { type: 'hintTierOpened', tier: 2 })).toBe(s);
    expect(reducer(s, { type: 'hintAnswerConfirmed' })).toBe(s);
    s = reducer(s, { type: 'hintTierOpened', tier: 1 });
    expect(s.hints).toEqual({ opened: { 'find-change': 1 }, record: [1] });
    // The same tier twice, and a skipped tier, are ignored.
    expect(reducer(s, { type: 'hintTierOpened', tier: 1 })).toBe(s);
    expect(reducer(s, { type: 'hintAnswerConfirmed' })).toBe(s);
    s = reducer(s, { type: 'hintTierOpened', tier: 2 });
    s = reducer(s, { type: 'hintAnswerConfirmed' });
    expect(s.hints.record).toEqual([1, 2, 3]);
    expect(s.hints.opened).toEqual({ 'find-change': 3 });
    expect(reducer(s, { type: 'hintAnswerConfirmed' })).toBe(s);
  });

  it('keeps a separate highest tier for each situation', () => {
    let s = reducer(stateAt(660), { type: 'hintTierOpened', tier: 1 });
    s = applyActions(s, { type: 'pin', id: A });
    // The situation is now find-normal; its own tier 1 is still to open.
    s = reducer(s, { type: 'hintTierOpened', tier: 1 });
    expect(s.hints.opened).toEqual({ 'find-change': 1, 'find-normal': 1 });
    expect(s.hints.record).toEqual([1, 1]);
  });

  it('a solved case offers tier 1 only', () => {
    const solved = applyActions(
      stateAt(660, [A, C, B]),
      { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
      { type: 'accused' },
    );
    const s = reducer(solved, { type: 'hintTierOpened', tier: 1 });
    expect(s.hints.record).toEqual([1]);
    expect(reducer(s, { type: 'hintTierOpened', tier: 2 })).toBe(s);
  });

  it('stores the Hint_Record on the accusation and never changes the verdict', () => {
    const hinted = applyActions(
      stateAt(660, [A, C, B]),
      { type: 'hintTierOpened', tier: 1 },
      { type: 'hintTierOpened', tier: 2 },
      { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
      { type: 'accused' },
    );
    expect(hinted.current?.hintRecord).toEqual([1, 2]);
    const plain = applyActions(
      stateAt(660, [A, C, B]),
      { type: 'hypothesisSelected', hypothesis: 'H3-jam' },
      { type: 'accused' },
    );
    expect(plain.current?.hintRecord).toEqual([]);
    expect(hinted.current?.result).toEqual(plain.current?.result);
  });

  it('opening a hint touches nothing else in the case state', () => {
    const before = stateAt(660, [A]);
    const after = reducer(before, { type: 'hintTierOpened', tier: 1 });
    expect({ ...after, hints: before.hints }).toEqual(before);
  });
});
