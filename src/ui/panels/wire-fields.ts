import { formatValue } from '../../engine';
import { decodeRequest, decodeResponse, toHex } from '../../sim';
import type { SignalCode, WireTapRecord } from '../../sim';
import { copy } from '../copy';

/** One labelled run of bytes of a frame, as hex text. */
export interface FieldGroup {
  label: string;
  hex: string;
}

type Range = readonly [label: string, from: number, to: number];

const L = copy.tap.label;

/** Byte offsets of the 12-byte FC03 request (register-map.md). */
const REQUEST_RANGES: readonly Range[] = [
  [L.transactionId, 0, 1],
  [L.protocolId, 2, 3],
  [L.length, 4, 5],
  [L.unitId, 6, 6],
  [L.functionCode, 7, 7],
  [L.startAddress, 8, 9],
  [L.quantity, 10, 11],
];

/** Byte offsets of the 19-byte FC03 response with five registers. */
const RESPONSE_RANGES: readonly Range[] = [
  [L.transactionId, 0, 1],
  [L.protocolId, 2, 3],
  [L.length, 4, 5],
  [L.unitId, 6, 6],
  [L.functionCode, 7, 7],
  [L.byteCount, 8, 8],
  [L.values, 9, 18],
];

function group(bytes: Uint8Array, ranges: readonly Range[]): FieldGroup[] {
  return ranges.map(([label, from, to]) => ({
    label,
    hex: toHex(bytes.subarray(from, to + 1)),
  }));
}

export const requestFields = (bytes: Uint8Array): FieldGroup[] =>
  group(bytes, REQUEST_RANGES);

export const responseFields = (bytes: Uint8Array): FieldGroup[] =>
  group(bytes, RESPONSE_RANGES);

/** Register order of the five-register poll (offsets 0 to 4). */
export const POLL_SIGNALS: readonly SignalCode[] = [
  'CUR',
  'TMP',
  'SPD',
  'STS',
  'VIB',
];

const UNITS: Readonly<Record<SignalCode, string>> = {
  CUR: copy.unit.CUR,
  TMP: copy.unit.TMP,
  SPD: copy.unit.SPD,
  VIB: copy.unit.VIB,
  STS: '',
};

export interface DecodedRow {
  address: number;
  code: SignalCode;
  raw: number;
  value: string;
}

/** Names of the set bits among Run, Torque warning, Thermal trip, E-stop; "none" when none. */
export function statusBitNames(raw: number): string {
  const names = copy.bit.filter((_, bit) => (raw & (1 << bit)) !== 0);
  return names.length === 0 ? copy.tap.stsNone : names.join(', ');
}

export function decodedRow(
  code: SignalCode,
  offset: number,
  raw: number,
): DecodedRow {
  const value =
    code === 'STS'
      ? statusBitNames(raw)
      : `${formatValue(code, raw)} ${UNITS[code]}`;
  return { address: 40001 + offset, code, raw, value };
}

export type DecodedPoll =
  | {
      ok: true;
      request: FieldGroup[];
      response: FieldGroup[];
      rows: DecodedRow[];
    }
  | {
      ok: false;
      requestHex: string;
      responseHex: string;
      /** Set when the response is a Modbus exception reply. */
      exceptionCode: number | null;
    };

/**
 * Decodes one poll for display. Any decode failure, exception reply or
 * register count other than five gives the raw hex and "Malformed frame" (6.3).
 */
export function decodePoll(record: WireTapRecord): DecodedPoll {
  const requestHex = toHex(record.request);
  const responseHex = toHex(record.response);
  const fail = (exceptionCode: number | null): DecodedPoll => ({
    ok: false,
    requestHex,
    responseHex,
    exceptionCode,
  });
  const req = decodeRequest(record.request);
  const res = decodeResponse(record.response);
  if (!req.ok || !res.ok) return fail(null);
  if (res.value.kind === 'exception') return fail(res.value.exceptionCode);
  const values = res.value.values;
  if (values.length !== 5) return fail(null);
  const rows = POLL_SIGNALS.map((code, offset) =>
    decodedRow(code, offset, values[offset] ?? 0),
  );
  return {
    ok: true,
    request: requestFields(record.request),
    response: responseFields(record.response),
    rows,
  };
}
