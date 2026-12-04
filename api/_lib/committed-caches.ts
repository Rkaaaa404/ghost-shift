import type { CaseId } from '../../src/sim';
import cacheJson from '../../src/data/cases/case-1/testimony-cache.json';

/**
 * The server's static testimony caches, by case. A registered case with no
 * entry is served from the live and template tiers.
 */
export const COMMITTED_CACHES: Partial<Record<CaseId, unknown>> = {
  'case-1': cacheJson,
};
