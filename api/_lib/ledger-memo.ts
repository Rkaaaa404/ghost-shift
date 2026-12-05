import { getEngineCase } from '../../src/engine';
import { runCase } from '../../src/sim';
import type { CaseId, EvidenceLedger } from '../../src/sim';

const ledgers = new Map<CaseId, EvidenceLedger>();

/**
 * The default-seed ledger, built on first use and reused for the life of the
 * server instance. `runCase` simulates 8 hours at 100 ms ticks, so it must not
 * run per request.
 */
export function getLedger(caseId: CaseId): EvidenceLedger {
  let ledger = ledgers.get(caseId);
  if (ledger === undefined) {
    ledger = runCase(caseId, getEngineCase(caseId).config.defaultSeed).ledger;
    ledgers.set(caseId, ledger);
  }
  return ledger;
}
