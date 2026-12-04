import { CASE_IDS, isCaseId } from '../sim/scenario/case-id';
import type { CaseId } from '../sim/scenario/case-id';
import { CASE_1_ENGINE } from './case-1';
import type { CaseConfig } from './case-config';
import { CASE_1_RULES } from './checker/case-1-table';
import type { CaseRules } from './checker/case-rules';
import { HYPOTHESIS_IDS } from './checker/types';
import type { HypothesisId } from './checker/types';

/** What `src/engine` knows about one case. */
export interface EngineCase {
  caseId: CaseId;
  config: CaseConfig;
  /** The accusation list, in display order. */
  hypotheses: readonly HypothesisId[];
  rules: CaseRules;
}

/** A declared id with no entry here is "not registered". */
const ENGINE_CASES: Partial<Record<CaseId, EngineCase>> = {
  'case-1': {
    caseId: 'case-1',
    config: CASE_1_ENGINE,
    hypotheses: HYPOTHESIS_IDS,
    rules: CASE_1_RULES,
  },
};

export function getEngineCase(caseId: CaseId): EngineCase {
  // isCaseId first: a plain-object lookup would answer for keys like 'constructor'.
  const entry = isCaseId(caseId) ? ENGINE_CASES[caseId] : undefined;
  if (entry === undefined) throw new RangeError(`Unknown case ID: ${caseId}`);
  return entry;
}

/** The registered ids, in `CASE_IDS` order. */
export function registeredCaseIds(): readonly CaseId[] {
  return CASE_IDS.filter((id) => ENGINE_CASES[id] !== undefined);
}

export function isRegisteredCase(value: unknown): value is CaseId {
  return isCaseId(value) && ENGINE_CASES[value] !== undefined;
}
