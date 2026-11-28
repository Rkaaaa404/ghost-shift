import { describe, expect, it } from 'vitest';
import type { GuideStep } from '../state/state';
import { objectiveText } from './objective';
import type { ObjectiveInput } from './objective';

const base: ObjectiveInput = {
  guide: { status: 'off' },
  visiblePinCount: 0,
  accusationCount: 0,
  solved: false,
  hintRecord: [],
};

describe('objectiveText', () => {
  it('shows what to find with the clue and report counts', () => {
    expect(
      objectiveText({ ...base, visiblePinCount: 3, accusationCount: 2 }),
    ).toBe('Find what stopped Line 3 · Clues: 3 · Reports filed: 2');
  });

  it('shows "Case solved" with the Hint_Record line', () => {
    expect(objectiveText({ ...base, solved: true })).toBe(
      'Case solved · Hints used: none',
    );
    expect(
      objectiveText({ ...base, solved: true, hintRecord: [1, 2, 3] }),
    ).toBe('Case solved · Hints used: 1, 2, 3');
  });

  it('shows the seven guide texts in the step order', () => {
    const expected = [
      'Guide 1/7: What happened',
      'Guide 2/7: Play the replay',
      'Guide 3/7: The loudest alarm is not always the cause',
      'Guide 4/7: Ask a machine',
      'Guide 5/7: Pin a clue',
      'Guide 6/7: Open the notebook',
      'Guide 7/7: Accuse',
    ];
    const texts = ([1, 2, 3, 4, 5, 6, 7] as GuideStep[]).map((step) =>
      objectiveText({
        ...base,
        guide: { status: 'running', step, baselineT: null },
      }),
    );
    expect(texts).toEqual(expected);
  });

  it('shows the find line while a closing note is up', () => {
    expect(
      objectiveText({
        ...base,
        guide: { status: 'closing', verdict: 'contradicted' },
        accusationCount: 1,
      }),
    ).toBe('Find what stopped Line 3 · Clues: 0 · Reports filed: 1');
  });

  it('shows "Case solved" over a replayed guide, so it matches the verdict', () => {
    expect(
      objectiveText({
        ...base,
        solved: true,
        guide: { status: 'running', step: 2, baselineT: null },
      }),
    ).toContain('Case solved');
  });
});
