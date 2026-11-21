import type {
  AlarmEntry,
  EvidenceEntry,
  EvidenceLedger,
  NoteEntry,
  SampleEntry,
  SignalCode,
  StatusChangeEntry,
  TrendEntry,
  WireTapRecord,
  Witness,
} from '../../sim';
import { WINDOW_END_T } from '../constants';

/** A log row: an alarm or a status-bit change. */
export type LogRow = AlarmEntry | StatusChangeEntry;
/** A timeline event: an alarm, a status-bit change or a note, all with t >= 0. */
export type TimelineEvent = AlarmEntry | StatusChangeEntry | NoteEntry;

export interface TrendSeries {
  /** All trend entries for the signal (every t is negative), in time order. */
  readonly entries: readonly TrendEntry[];
  /** Lowest raw value; the earliest entry on ties. Undefined when there are no entries. */
  readonly lowest: TrendEntry | undefined;
  /** Highest raw value; the earliest entry on ties. Undefined when there are no entries. */
  readonly highest: TrendEntry | undefined;
}

/**
 * Per-second view of the ledger. Every accessor takes the cursor and returns
 * only data with t <= cursor (the trend series are the one exception: they are
 * context from before the window and always visible).
 */
export interface LedgerIndex {
  /** One sample per second, index = t in 0..900. */
  readonly samples: Readonly<
    Record<SignalCode, readonly (SampleEntry | undefined)[]>
  >;
  readonly trend: Readonly<Record<'VIB' | 'TMP', TrendSeries>>;
  /** Alarm, status-change and note entries with t >= 0, in ledger order. */
  readonly events: readonly TimelineEvent[];
  /** Wire-tap record per second, index = t in 0..900. */
  readonly tap: readonly (WireTapRecord | undefined)[];
  /** Earliest t of an entry owned by the witness, or Infinity. */
  readonly firstOwnT: Readonly<Record<Witness, number>>;
  sampleAt(code: SignalCode, c: number): SampleEntry | undefined;
  eventsUpTo(c: number): readonly TimelineEvent[];
  /** Largest event t strictly below c, or null when there is none. */
  previousEventT(c: number): number | null;
  logRowsUpTo(c: number): readonly LogRow[];
  alarmsUpTo(c: number): readonly AlarmEntry[];
  /** Notes with t <= c; notes written before the window (t < 0) are always included. */
  notesUpTo(c: number): readonly NoteEntry[];
  pollAt(c: number): WireTapRecord | undefined;
  isSilent(witness: Witness, c: number): boolean;
  tOf(id: string): number | undefined;
  isVisible(id: string, c: number): boolean;
}

const ALL_SIGNALS: readonly SignalCode[] = ['CUR', 'TMP', 'SPD', 'STS', 'VIB'];
const ALL_WITNESSES: readonly Witness[] = [
  'drive',
  'stator',
  'belt',
  'logbook',
  'bearing',
  'day-shift',
  'night-watch',
];

/** Number of leading items with `t <= limit`; the items must be sorted by t. */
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

/** A frozen prefix accessor with a one-entry memo, so repeated reads in one render are free. */
function prefixAccessor<T extends { t: number }>(
  items: readonly T[],
  floor = Number.NEGATIVE_INFINITY,
): (c: number) => readonly T[] {
  let lastKey: number | undefined;
  let lastValue: readonly T[] = Object.freeze([]);
  return (c) => {
    const limit = Math.max(c, floor);
    if (lastKey === limit) return lastValue;
    lastKey = limit;
    lastValue = Object.freeze(items.slice(0, upperBound(items, limit)));
    return lastValue;
  };
}

function buildTrend(entries: readonly TrendEntry[]): TrendSeries {
  let lowest: TrendEntry | undefined;
  let highest: TrendEntry | undefined;
  for (const e of entries) {
    if (lowest === undefined || e.raw < lowest.raw) lowest = e;
    if (highest === undefined || e.raw > highest.raw) highest = e;
  }
  return Object.freeze({
    entries: Object.freeze([...entries]),
    lowest,
    highest,
  });
}

export function buildLedgerIndex(ledger: EvidenceLedger): LedgerIndex {
  const samples = {} as Record<SignalCode, (SampleEntry | undefined)[]>;
  for (const code of ALL_SIGNALS) {
    samples[code] = new Array<SampleEntry | undefined>(WINDOW_END_T + 1).fill(
      undefined,
    );
  }
  const trendEntries: Record<'VIB' | 'TMP', TrendEntry[]> = {
    VIB: [],
    TMP: [],
  };
  const events: TimelineEvent[] = [];
  const logRows: LogRow[] = [];
  const alarms: AlarmEntry[] = [];
  const notes: NoteEntry[] = [];
  const firstOwnT = {} as Record<Witness, number>;
  for (const w of ALL_WITNESSES) firstOwnT[w] = Number.POSITIVE_INFINITY;

  for (const e of ledger.entries as readonly EvidenceEntry[]) {
    if (e.t < (firstOwnT[e.witness] ?? Number.POSITIVE_INFINITY)) {
      firstOwnT[e.witness] = e.t;
    }
    switch (e.kind) {
      case 'sample':
        if (e.t >= 0 && e.t <= WINDOW_END_T)
          (samples[e.code] as (SampleEntry | undefined)[])[e.t] = e;
        break;
      case 'trend':
        trendEntries[e.code].push(e);
        break;
      case 'alarm':
        alarms.push(e);
        logRows.push(e);
        if (e.t >= 0) events.push(e);
        break;
      case 'status-change':
        logRows.push(e);
        if (e.t >= 0) events.push(e);
        break;
      case 'note':
        notes.push(e);
        if (e.t >= 0) events.push(e);
        break;
    }
  }

  const tap = new Array<WireTapRecord | undefined>(WINDOW_END_T + 1).fill(
    undefined,
  );
  for (const r of ledger.wireTap) {
    if (r.t >= 0 && r.t <= WINDOW_END_T) tap[r.t] = r;
  }

  const logRowsFrom = logRows.filter((r) => r.t >= 0);
  const eventsUpTo = prefixAccessor(events);
  const logRowsUpTo = prefixAccessor(logRowsFrom);
  const alarmsUpTo = prefixAccessor(alarms);
  const notesUpTo = prefixAccessor(notes, -1);

  const frozenSamples = {} as Record<
    SignalCode,
    readonly (SampleEntry | undefined)[]
  >;
  for (const code of ALL_SIGNALS)
    frozenSamples[code] = Object.freeze(samples[code]);

  const tOf = (id: string): number | undefined => ledger.byId(id)?.t;

  const index: LedgerIndex = {
    samples: Object.freeze(frozenSamples),
    trend: Object.freeze({
      VIB: buildTrend(trendEntries.VIB),
      TMP: buildTrend(trendEntries.TMP),
    }),
    events: Object.freeze(events),
    tap: Object.freeze(tap),
    firstOwnT: Object.freeze(firstOwnT),
    sampleAt: (code, c) => frozenSamples[code][c],
    eventsUpTo,
    previousEventT(c) {
      // Last event with t < c: the prefix with t <= c - 1 (all t are integers).
      const n = upperBound(events, c - 1);
      return n === 0 ? null : (events[n - 1] as TimelineEvent).t;
    },
    logRowsUpTo,
    alarmsUpTo,
    notesUpTo,
    pollAt: (c) => tap[c],
    isSilent: (witness, c) => firstOwnT[witness] > c,
    tOf,
    isVisible(id, c) {
      const t = tOf(id);
      return t !== undefined && t <= c;
    },
  };
  return Object.freeze(index);
}
