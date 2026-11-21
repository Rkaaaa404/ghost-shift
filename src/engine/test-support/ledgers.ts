import { runCase } from '../../sim';
import type { EvidenceLedger } from '../../sim';
import { CASE_1_DEFAULT_SEED } from '../../data/cases/case-1/scenario';

/** Seeds the full-case tests share. Each `runCase` simulates 288 000 ticks, so ledgers are memoized. */
export const PBT_SEEDS: readonly number[] = [
  CASE_1_DEFAULT_SEED,
  1,
  0x0badc0de,
];

const memo = new Map<number, EvidenceLedger>();

/** The Case 1 ledger for any seed, built once per seed. */
export function ledgerForSeed(seed: number): EvidenceLedger {
  let ledger = memo.get(seed);
  if (ledger === undefined) {
    ledger = runCase('case-1', seed).ledger;
    memo.set(seed, ledger);
  }
  return ledger;
}

export function defaultLedger(): EvidenceLedger {
  return ledgerForSeed(CASE_1_DEFAULT_SEED);
}

export function seedOneLedger(): EvidenceLedger {
  return ledgerForSeed(1);
}

export function badC0deLedger(): EvidenceLedger {
  return ledgerForSeed(0x0badc0de);
}
