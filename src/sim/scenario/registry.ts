import { CASE_1 } from '../../data/cases/case-1/scenario';
import { CASE_1_NOTES } from '../../data/cases/case-1/notes';
import type { CaseNote, CaseScript } from './types';

/** The only module in src/sim that imports src/data/cases/*. */
export function getCaseScript(caseId: string): CaseScript {
  if (caseId === 'case-1') return CASE_1;
  throw new RangeError(`Unknown case ID: ${caseId}`);
}

export function getCaseNotes(caseId: string): readonly CaseNote[] {
  if (caseId === 'case-1') return CASE_1_NOTES;
  throw new RangeError(`Unknown case ID: ${caseId}`);
}
