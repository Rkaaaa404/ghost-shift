import { hhmm, hhmmss } from '../clock';
import type { EvidenceId, SignalCode } from './evidence';

/** Register-map.md ID formats. */
export const SAMPLE_ID_RE = /^EV-(CUR|TMP|SPD|STS|VIB)-\d{6}$/;
export const STATUS_CHANGE_ID_RE = /^EV-STS-\d{6}-B[0-3]$/;
export const ALARM_ID_RE = /^EV-ALM-[1-9]\d*$/;
export const NOTE_ID_RE = /^EV-NOTE-[1-9]\d*$/;
export const TREND_ID_RE = /^EV-TRD-(TMP|VIB)-\d{4}$/;

const ALL_ID_RES: readonly RegExp[] = [
  SAMPLE_ID_RE,
  STATUS_CHANGE_ID_RE,
  ALARM_ID_RE,
  NOTE_ID_RE,
  TREND_ID_RE,
];

export function isValidEvidenceId(id: string): boolean {
  return ALL_ID_RES.some((re) => re.test(id));
}

export function sampleId(code: SignalCode, t: number): EvidenceId {
  return `EV-${code}-${hhmmss(t)}` as EvidenceId;
}

export function statusChangeId(t: number, bit: 0 | 1 | 2 | 3): EvidenceId {
  return `EV-STS-${hhmmss(t)}-B${bit}` as EvidenceId;
}

export function alarmId(n: number): EvidenceId {
  return `EV-ALM-${n}` as EvidenceId;
}

export function noteId(n: number): EvidenceId {
  return `EV-NOTE-${n}` as EvidenceId;
}

export function trendId(code: 'VIB' | 'TMP', t: number): EvidenceId {
  return `EV-TRD-${code}-${hhmm(t)}` as EvidenceId;
}
