import { SimError } from '../errors';
import { toHex } from '../modbus/codec';
import type { CaseNote } from '../scenario/types';
import type {
  EvidenceEntry,
  EvidenceLedger,
  NoteEntry,
  RegisterAddress,
  WireTapRecord,
} from './evidence';
import { noteId } from './ids';
import { noteSummary } from './summary';

/** Raw register ceilings from register-map.md, by register address. */
const RAW_MAX_BY_REGISTER: Readonly<Record<RegisterAddress, number>> = {
  40001: 600,
  40002: 2000,
  40003: 1500,
  40004: 15,
  40005: 5000,
};

function assertSorted(items: readonly { t: number }[], what: string): void {
  for (let i = 1; i < items.length; i++) {
    const prev = items[i - 1] as { t: number };
    const cur = items[i] as { t: number };
    if (cur.t < prev.t) {
      throw new SimError(
        `${what} not sorted by t: index ${i} has t=${cur.t} after t=${prev.t}`,
      );
    }
  }
}

function assertEntryValid(entry: EvidenceEntry): void {
  if (!Number.isInteger(entry.t)) {
    throw new SimError(`Entry ${entry.id} has non-integer t=${entry.t}`);
  }
  if (entry.register !== null) {
    const max = RAW_MAX_BY_REGISTER[entry.register];
    const raw = entry.raw;
    if (!Number.isInteger(raw) || raw < 0 || raw > max) {
      throw new SimError(
        `Entry ${entry.id} raw ${raw} is outside 0-${max} for register ${entry.register}`,
      );
    }
  }
}

/** Index of the first element with `t > limit` (binary search upper bound). */
function upperBound(items: readonly { t: number }[], limit: number): number {
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((items[mid] as { t: number }).t <= limit) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function assertNotNaN(t: number): void {
  if (Number.isNaN(t)) throw new RangeError('visibleAt time must not be NaN');
}

/**
 * Builds the indexed, frozen ledger from entries already sorted by `t`,
 * re-running the same validation (used after a worker transfer).
 */
export function ledgerFromEntries(
  entries: readonly EvidenceEntry[],
  wireTap: readonly WireTapRecord[],
): EvidenceLedger {
  assertSorted(entries, 'Ledger entries');
  assertSorted(wireTap, 'Wire-tap records');
  const seen = new Set<string>();
  for (const entry of entries) {
    assertEntryValid(entry);
    if (seen.has(entry.id)) {
      throw new SimError(`Duplicate evidence ID ${entry.id}`);
    }
    seen.add(entry.id);
  }
  const frozenEntries = Object.freeze(
    entries.map((e) => Object.freeze({ ...e })),
  );
  const frozenTap = Object.freeze(
    wireTap.map((r) =>
      Object.freeze({
        t: r.t,
        transactionId: r.transactionId,
        request: r.request,
        response: r.response,
      }),
    ),
  );
  const byIdIndex = new Map<string, EvidenceEntry>();
  for (const e of frozenEntries) byIdIndex.set(e.id, e);

  return {
    entries: frozenEntries,
    wireTap: frozenTap,
    byId: (id) => byIdIndex.get(id),
    visibleAt(t) {
      assertNotNaN(t);
      return Object.freeze(
        frozenEntries.slice(0, upperBound(frozenEntries, t)),
      );
    },
    wireTapAt(t) {
      assertNotNaN(t);
      return Object.freeze(frozenTap.slice(0, upperBound(frozenTap, t)));
    },
  };
}

function noteEntry(note: CaseNote): NoteEntry {
  return {
    kind: 'note',
    id: noteId(note.n),
    t: note.t,
    witness: note.witness,
    n: note.n,
    text: note.text,
    register: null,
    raw: null,
    summary: noteSummary(note.n, note.text),
  };
}

/**
 * Merges the simulator's entries (already in emission order, so sorted by `t`)
 * with the case notes. Stable sort by `t`: ties keep emission order, then notes.
 */
export function buildLedger(
  simEntries: readonly EvidenceEntry[],
  notes: readonly CaseNote[],
  wireTap: readonly WireTapRecord[] = [],
): EvidenceLedger {
  assertSorted(simEntries, 'Simulator entries');
  const merged = [...simEntries, ...notes.map(noteEntry)];
  merged.sort((a, b) => a.t - b.t);
  return ledgerFromEntries(merged, wireTap);
}

function jsonString(value: string): string {
  return JSON.stringify(value);
}

function canonicalEntry(e: EvidenceEntry): string {
  const head = `"id":${jsonString(e.id)},"t":${e.t},"kind":${jsonString(e.kind)},"witness":${jsonString(e.witness)}`;
  const tail = `"summary":${jsonString(e.summary)}`;
  switch (e.kind) {
    case 'sample':
      return `{${head},"code":${jsonString(e.code)},"register":${e.register},"raw":${e.raw},${tail}}`;
    case 'trend':
      return `{${head},"code":${jsonString(e.code)},"register":${e.register},"raw":${e.raw},${tail}}`;
    case 'status-change':
      return `{${head},"register":${e.register},"raw":${e.raw},"bit":${e.bit},"value":${e.value},"scanMs":${e.scanMs},${tail}}`;
    case 'alarm':
      return `{${head},"n":${e.n},"text":${jsonString(e.text)},"scanMs":${e.scanMs},${tail}}`;
    case 'note':
      return `{${head},"n":${e.n},"text":${jsonString(e.text)},${tail}}`;
  }
}

function canonicalTap(r: WireTapRecord): string {
  return `{"t":${r.t},"transactionId":${r.transactionId},"request":"${toHex(r.request)}","response":"${toHex(r.response)}"}`;
}

/** Canonical JSON: fixed key order, wire-tap bytes as hex. Equal ledgers give equal strings. */
export function serializeLedger(ledger: EvidenceLedger): string {
  return `{"entries":[${ledger.entries.map(canonicalEntry).join(',')}],"wireTap":[${ledger.wireTap.map(canonicalTap).join(',')}]}`;
}
