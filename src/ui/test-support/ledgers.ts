import cacheJson from '../../data/cases/case-1/testimony-cache.json';
import { CASE_1_DEFAULT_SEED } from '../../data/cases/case-1/scenario';
import { parseTestimonyCache } from '../../engine';
import type { TestimonyCache } from '../../engine';
import { ledgerFromEntries, runCase } from '../../sim';
import type { EvidenceLedger } from '../../sim';

const ledgersBySeed = new Map<number, EvidenceLedger>();

/** Full-case ledger for a seed, built at most once per test file. */
export function ledgerForSeed(seed: number): EvidenceLedger {
  let ledger = ledgersBySeed.get(seed);
  if (ledger === undefined) {
    ledger = runCase('case-1', seed).ledger;
    ledgersBySeed.set(seed, ledger);
  }
  return ledger;
}

export function defaultLedger(): EvidenceLedger {
  return ledgerForSeed(CASE_1_DEFAULT_SEED);
}

/** The ledger as it would be known at cursor `c`: nothing later exists in it. */
export function truncated(ledger: EvidenceLedger, c: number): EvidenceLedger {
  return ledgerFromEntries(ledger.visibleAt(c), ledger.wireTapAt(c));
}

let parsedCache: TestimonyCache | undefined;

/** The committed testimony cache, parsed once. */
export function committedCache(): TestimonyCache {
  if (parsedCache === undefined) {
    const parsed = parseTestimonyCache(cacheJson);
    if (!parsed.ok) {
      throw new Error(
        `Committed testimony cache is invalid: ${parsed.error.message}`,
      );
    }
    parsedCache = parsed.value;
  }
  return parsedCache;
}
