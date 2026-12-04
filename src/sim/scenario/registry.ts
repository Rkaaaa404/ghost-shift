import { CASE_1 } from '../../data/cases/case-1/scenario';
import { CASE_1_NOTES } from '../../data/cases/case-1/notes';
import { isCaseId, type CaseId } from './case-id';
import type { CaseNote, CaseScript } from './types';

/** What `src/sim` knows about one case: its script and its human notes. */
export interface SimCase {
  caseId: CaseId;
  script: CaseScript;
  notes: readonly CaseNote[];
}

/** A declared id with no entry here is "not registered". */
const SIM_CASES: Partial<Record<CaseId, SimCase>> = {
  'case-1': { caseId: 'case-1', script: CASE_1, notes: CASE_1_NOTES },
};

/** The only module in src/sim that imports src/data/cases/*. */
export function getSimCase(caseId: CaseId): SimCase {
  // isCaseId first: a plain-object lookup would answer for keys like 'constructor'.
  const sim = isCaseId(caseId) ? SIM_CASES[caseId] : undefined;
  if (sim === undefined) throw new RangeError(`Unknown case ID: ${caseId}`);
  return sim;
}

export function getCaseScript(caseId: CaseId): CaseScript {
  return getSimCase(caseId).script;
}

export function getCaseNotes(caseId: CaseId): readonly CaseNote[] {
  return getSimCase(caseId).notes;
}
