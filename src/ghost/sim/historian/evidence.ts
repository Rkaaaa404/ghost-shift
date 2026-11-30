/** The single shared evidence module: entry types, witnesses, and the ledger interface. */

export type SignalCode = 'CUR' | 'TMP' | 'SPD' | 'STS' | 'VIB';
export type RegisterAddress = 40001 | 40002 | 40003 | 40004 | 40005;
export type Witness =
  | 'drive'
  | 'stator'
  | 'belt'
  | 'logbook'
  | 'bearing'
  | 'day-shift'
  | 'night-watch';
export type EvidenceId = string & { readonly __brand: 'EvidenceId' };
export type AlarmText = 'TORQUE WARNING' | 'MOTOR OVERTEMP TRIP' | 'E-STOP';

/** Register address per signal (register-map.md). */
export const REGISTER_BY_CODE: Readonly<Record<SignalCode, RegisterAddress>> = {
  CUR: 40001,
  TMP: 40002,
  SPD: 40003,
  STS: 40004,
  VIB: 40005,
};

/** Witness per signal (product.md). Alarms and status changes belong to the logbook. */
export const WITNESS_BY_CODE: Readonly<Record<SignalCode, Witness>> = {
  CUR: 'drive',
  TMP: 'stator',
  SPD: 'belt',
  STS: 'logbook',
  VIB: 'bearing',
};

interface EntryBase {
  id: EvidenceId;
  /** Integer simulated seconds relative to 01:50:00; negative before the window. */
  t: number;
  witness: Witness;
  summary: string;
}

export interface SampleEntry extends EntryBase {
  kind: 'sample';
  code: SignalCode;
  register: RegisterAddress;
  raw: number;
}

export interface TrendEntry extends EntryBase {
  kind: 'trend';
  code: 'VIB' | 'TMP';
  register: 40002 | 40005;
  raw: number;
}

export interface StatusChangeEntry extends EntryBase {
  kind: 'status-change';
  register: 40004;
  /** Status word after the change. */
  raw: number;
  bit: 0 | 1 | 2 | 3;
  value: 0 | 1;
  scanMs: number;
}

export interface AlarmEntry extends EntryBase {
  kind: 'alarm';
  n: number;
  text: AlarmText;
  register: null;
  raw: null;
  scanMs: number;
}

export interface NoteEntry extends EntryBase {
  kind: 'note';
  n: number;
  text: string;
  register: null;
  raw: null;
}

export type EvidenceEntry =
  SampleEntry | TrendEntry | StatusChangeEntry | AlarmEntry | NoteEntry;

export interface WireTapRecord {
  t: number;
  transactionId: number;
  request: Uint8Array;
  response: Uint8Array;
}

export interface EvidenceLedger {
  /** Sorted by `t`, frozen. */
  readonly entries: readonly EvidenceEntry[];
  readonly wireTap: readonly WireTapRecord[];
  byId(id: string): EvidenceEntry | undefined;
  /** Entries with `e.t <= t`. Throws `RangeError` on NaN. */
  visibleAt(t: number): readonly EvidenceEntry[];
  /** Wire-tap records with `r.t <= t`. Throws `RangeError` on NaN. */
  wireTapAt(t: number): readonly WireTapRecord[];
}
