import {
  CASE_1_BANDS,
  CASE_1_DEFAULT_SEED,
} from '../data/cases/case-1/scenario';
import type { CaseConfig } from './case-config';
import { CASE_1_BUCKET_STARTS } from './narrator/buckets';

export const CASE_1_ENGINE: CaseConfig = {
  caseId: 'case-1',
  defaultSeed: CASE_1_DEFAULT_SEED,
  windowEndT: 900,
  bands: CASE_1_BANDS,
  bucketStarts: CASE_1_BUCKET_STARTS,
};
