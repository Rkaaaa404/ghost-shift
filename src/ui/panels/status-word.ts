import type { LedgerIndex } from '../data/ledger-index';

/** Bit 1 of the status word: the torque warning, latched until acknowledged. */
export const TORQUE_WARNING_MASK = 1 << 1;

/** The status word shown at the cursor, and the entry it comes from. */
export interface StatusWord {
  id: string;
  raw: number;
}

/**
 * The status word as the Logbook knows it at the cursor.
 *
 * The historian polls the register once a second, before the PLC scan of that
 * second, so the poll sample at t still shows the word from before a change
 * that happens at t (the sample at 380 is 0x0001 although bit 1 sets at 380).
 * A status-change entry at exactly t is later than that poll and is the word
 * "after the change". From t + 1 on, the sample shows the new word again.
 */
export function statusWordAt(
  index: LedgerIndex,
  cursor: number,
): StatusWord | undefined {
  let changed: StatusWord | undefined;
  for (const row of index.logRowsUpTo(cursor)) {
    if (row.kind === 'status-change' && row.t === cursor) {
      changed = { id: row.id, raw: row.raw };
    }
  }
  if (changed !== undefined) return changed;
  const sample = index.sampleAt('STS', cursor);
  return sample === undefined ? undefined : { id: sample.id, raw: sample.raw };
}

/** True while the torque-warning bit is set at the cursor. */
export function torqueLatched(index: LedgerIndex, cursor: number): boolean {
  const word = statusWordAt(index, cursor);
  return word !== undefined && (word.raw & TORQUE_WARNING_MASK) !== 0;
}
