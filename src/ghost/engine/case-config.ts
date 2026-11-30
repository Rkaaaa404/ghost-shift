import type { Bands } from '../sim/scenario/types';

export type { Bands };

/** Per-case constants the engine needs. The Case 1 value lives in `case-1.ts`. */
export interface CaseConfig {
  caseId: 'case-1';
  defaultSeed: number;
  windowEndT: 900;
  bands: Bands;
  bucketStarts: readonly number[];
}
