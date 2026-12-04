import type { CaseId } from '../sim/scenario/case-id';
import type { Bands } from '../sim/scenario/types';

export type { Bands };

/** Per-case constants the engine needs. The Case 1 value lives in `case-1.ts`. */
export interface CaseConfig {
  caseId: CaseId;
  defaultSeed: number;
  windowEndT: number;
  bands: Bands;
  bucketStarts: readonly number[];
}
