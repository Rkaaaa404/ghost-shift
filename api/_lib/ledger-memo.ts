import { runCase } from '../../src/ghost/sim';
import type { EvidenceLedger } from '../../src/ghost/sim';
import { CASE_1_ENGINE } from '../../src/ghost/engine/case-1';

const ledgers = new Map<'case-1', EvidenceLedger>();

/**
 * The default-seed ledger, built on first use and reused for the life of the
 * server instance. `runCase` simulates 8 hours at 100 ms ticks, so it must not
 * run per request.
 */
export function getLedger(caseId: 'case-1'): EvidenceLedger {
  let ledger = ledgers.get(caseId);
  if (ledger === undefined) {
    ledger = runCase(caseId, CASE_1_ENGINE.defaultSeed).ledger;
    ledgers.set(caseId, ledger);
  }
  return ledger;
}
