import { describe, expect, it } from 'vitest';
import { CASE_1_NOTES } from '../../data/cases/case-1/notes';
import { CASE_1 } from '../../data/cases/case-1/scenario';
import { CASE_IDS, type CaseId } from './case-id';
import { getCaseNotes, getCaseScript, getSimCase } from './registry';

describe('sim registry', () => {
  it('serves the Case 1 script and notes as the same objects', () => {
    expect(getCaseScript('case-1')).toBe(CASE_1);
    expect(getCaseNotes('case-1')).toBe(CASE_1_NOTES);
  });

  it('getSimCase returns the case id with its script and notes', () => {
    const sim = getSimCase('case-1');
    expect(sim.caseId).toBe('case-1');
    expect(sim.script).toBe(CASE_1);
    expect(sim.notes).toBe(CASE_1_NOTES);
  });

  it.each(CASE_IDS.filter((id) => id !== 'case-1'))(
    'throws RangeError for the declared but unregistered %s',
    (id) => {
      const message = `Unknown case ID: ${id}`;
      expect(() => getSimCase(id)).toThrow(new RangeError(message));
      expect(() => getCaseScript(id)).toThrow(new RangeError(message));
      expect(() => getCaseNotes(id)).toThrow(new RangeError(message));
    },
  );
});

describe('prototype keys', () => {
  it('rejects keys such as constructor instead of answering from Object.prototype', () => {
    expect(() => getSimCase('constructor' as CaseId)).toThrow(RangeError);
  });
});
