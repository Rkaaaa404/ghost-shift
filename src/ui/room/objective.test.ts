import { describe, expect, it } from 'vitest';
import type { GuideStep } from '../state/state';
import { objectiveText } from './objective';
import type { ObjectiveInput } from './objective';

const DOT = '\u00b7';

const base: ObjectiveInput = {
  leadsDone: [],
  solved: false,
  hintRecord: [],
};

describe('objectiveText (8.6)', () => {
  it('shows the open Lead by number and title', () => {
    expect(objectiveText(base)).toBe('Lead 1/4: Check the cover story');
    expect(objectiveText({ ...base, leadsDone: [1] })).toBe(
      'Lead 2/4: Rewind before the warning',
    );
  });

  it('skips the Leads that are done, in any order', () => {
    expect(objectiveText({ ...base, leadsDone: [1, 3] })).toBe(
      'Lead 2/4: Rewind before the warning',
    );
    expect(objectiveText({ ...base, leadsDone: [2, 3, 4] })).toBe(
      'Lead 1/4: Check the cover story',
    );
  });

  it('says the report is filed when all four Leads are done', () => {
    expect(objectiveText({ ...base, leadsDone: [1, 2, 3, 4] })).toBe(
      'Report filed. Read the verdict, then try again.',
    );
  });

  it('shows "Case solved" with the Hint_Record line', () => {
    expect(objectiveText({ ...base, solved: true })).toBe(
      `Case solved ${DOT} Hints used: none`,
    );
    expect(
      objectiveText({ ...base, solved: true, hintRecord: [1, 2, 3] }),
    ).toBe(`Case solved ${DOT} Hints used: 1, 2, 3`);
  });

  it('shows "Case solved" even when every Lead is done', () => {
    const leadsDone: GuideStep[] = [1, 2, 3, 4];
    expect(objectiveText({ ...base, leadsDone, solved: true })).toContain(
      'Case solved',
    );
  });
});
