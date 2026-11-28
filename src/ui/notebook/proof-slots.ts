import type { EvidenceEntry, SignalCode } from '../../sim';
import { CASE_1_BANDS } from '../../data/cases/case-1/scenario';
import type { LedgerIndex } from '../data/ledger-index';

/**
 * The Proof_Board: the visible pins sorted into "normal before, first change,
 * resulting strain" (gameplay-clarity 6.1 to 6.8). Pure: it classifies the IDs it
 * is given and never reads the Cursor, a hypothesis or the checker.
 */
export interface ProofBoard {
  /** Normal before, first change, resulting strain. Each is an evidence ID or null. */
  readonly slots: readonly [string | null, string | null, string | null];
  /** Every other input ID, by time then ID; unresolved IDs last, by ID. */
  readonly supporting: readonly string[];
  /** Slot 3 is empty and an alarm is pinned: the alarm only shouts. */
  readonly needsStrainSignalTip: boolean;
  /** All three slots are filled. A full board is not a verdict. */
  readonly complete: boolean;
}

type BandedCode = Extract<SignalCode, 'CUR' | 'TMP' | 'SPD' | 'VIB'>;
const BANDED_CODES: readonly BandedCode[] = ['CUR', 'TMP', 'SPD', 'VIB'];
/** Every signal, so a status-word sample resolves and then fills no slot. */
const SIGNAL_CODES: readonly SignalCode[] = ['CUR', 'TMP', 'SPD', 'STS', 'VIB'];

/** The entry behind an ID, or undefined when the index cannot resolve it. */
function resolve(id: string, index: LedgerIndex): EvidenceEntry | undefined {
  const t = index.tOf(id);
  if (t === undefined) return undefined;
  if (t >= 0) {
    for (const code of SIGNAL_CODES) {
      const sample = index.samples[code][t];
      if (sample !== undefined && sample.id === id) return sample;
    }
    return index.events.find((e) => e.id === id);
  }
  return (
    index.trend.VIB.entries.find((e) => e.id === id) ??
    index.trend.TMP.entries.find((e) => e.id === id) ??
    index.notesUpTo(-1).find((e) => e.id === id)
  );
}

function bandedCode(e: EvidenceEntry): BandedCode | undefined {
  if (e.kind !== 'sample') return undefined;
  return (BANDED_CODES as readonly SignalCode[]).includes(e.code)
    ? (e.code as BandedCode)
    : undefined;
}

/** A banded sample: true when out of band, false when in band, undefined otherwise. */
function outOfBand(e: EvidenceEntry): boolean | undefined {
  const code = bandedCode(e);
  if (code === undefined || e.kind !== 'sample') return undefined;
  const [lo, hi] = CASE_1_BANDS[code];
  return e.raw < lo || e.raw > hi;
}

function compareTimeThenId(a: EvidenceEntry, b: EvidenceEntry): number {
  if (a.t !== b.t) return a.t - b.t;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Latest in-band sample by t; a tie prefers the code of slot 2, then the lower ID. */
function latestInBand(
  candidates: readonly EvidenceEntry[],
  slot2Code: BandedCode | undefined,
): EvidenceEntry | undefined {
  let best: EvidenceEntry | undefined;
  for (const e of candidates) {
    if (best === undefined) {
      best = e;
      continue;
    }
    if (e.t !== best.t) {
      if (e.t > best.t) best = e;
      continue;
    }
    const sameCode = bandedCode(e) === slot2Code;
    const bestSameCode = bandedCode(best) === slot2Code;
    if (sameCode !== bestSameCode) {
      if (sameCode) best = e;
      continue;
    }
    if (e.id < best.id) best = e;
  }
  return best;
}

/**
 * Sorts the pinned IDs into the three slots. Duplicate IDs count once. The result
 * depends only on the set of IDs and the index, never on their order.
 */
export function buildProofBoard(
  visiblePinIds: readonly string[],
  index: LedgerIndex,
): ProofBoard {
  const resolved: EvidenceEntry[] = [];
  const unresolved: string[] = [];
  for (const id of new Set(visiblePinIds)) {
    const entry = resolve(id, index);
    if (entry === undefined) unresolved.push(id);
    else resolved.push(entry);
  }
  resolved.sort(compareTimeThenId);

  // Slot 2: the earliest out-of-band sample.
  const slot2 = resolved.find((e) => outOfBand(e) === true);
  const slot2Code = slot2 === undefined ? undefined : bandedCode(slot2);

  // Slot 1: the latest in-band sample, no later than slot 2 when slot 2 is filled.
  const slot1 = latestInBand(
    resolved.filter(
      (e) => outOfBand(e) === false && (slot2 === undefined || e.t <= slot2.t),
    ),
    slot2Code,
  );

  // Slot 3: an out-of-band sample of another code at or after slot 2, or a status change set to 1.
  const slot3 = resolved.find(
    (e) =>
      (slot2 !== undefined &&
        outOfBand(e) === true &&
        bandedCode(e) !== slot2Code &&
        e.t >= slot2.t) ||
      (e.kind === 'status-change' && e.value === 1),
  );

  const slotted = new Set<string>(
    [slot1, slot2, slot3]
      .filter((e): e is EvidenceEntry => e !== undefined)
      .map((e) => e.id),
  );
  const supporting = [
    ...resolved.filter((e) => !slotted.has(e.id)).map((e) => e.id),
    ...unresolved.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
  ];

  return Object.freeze({
    slots: Object.freeze([
      slot1?.id ?? null,
      slot2?.id ?? null,
      slot3?.id ?? null,
    ]) as ProofBoard['slots'],
    supporting: Object.freeze(supporting),
    needsStrainSignalTip:
      slot3 === undefined && resolved.some((e) => e.kind === 'alarm'),
    complete: slot1 !== undefined && slot2 !== undefined && slot3 !== undefined,
  });
}
