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

/** Byte offsets of an FC03 exception reply (9 bytes). */
const EXCEPTION_RANGES: readonly Range[] = [
  [L.transactionId, 0, 1],
  [L.protocolId, 2, 3],
  [L.length, 4, 5],
  [L.unitId, 6, 6],
  [L.functionCode, 7, 7],
  [L.exceptionCode, 8, 8],
];

/** The groups of an FC03 response with any register count; the byte count byte says how many. */
export function responseFieldsFor(bytes: Uint8Array): FieldGroup[] {
  const count = bytes[8] ?? 0;
  const ranges: Range[] = RESPONSE_RANGES.slice(0, 6);
  ranges.push([L.values, 9, 8 + count]);
  return group(bytes, ranges);
}

export const exceptionFields = (bytes: Uint8Array): FieldGroup[] =>
  group(bytes, EXCEPTION_RANGES);

export const PROBE_MAX_OFFSET = 0xffff;
export const PROBE_MAX_QUANTITY = 125;

/**
 * Parses the probe form: whole numbers only, offset 0 to 65535, quantity 1 to
 * 125, and the last register within 65535 (the codec rejects anything else).
 */
export function parseProbeForm(
  offset: string,
  quantity: string,
): { offset: number; quantity: number } | null {
  if (!/^\d{1,5}$/.test(offset.trim()) || !/^\d{1,3}$/.test(quantity.trim())) {
    return null;
  }
  const o = Number(offset);
  const q = Number(quantity);
  if (o > PROBE_MAX_OFFSET || q < 1 || q > PROBE_MAX_QUANTITY) return null;
  if (o + q - 1 > PROBE_MAX_OFFSET) return null;
  return { offset: o, quantity: q };
}

/**
 * The 12 bytes of an FC03 request for unit 1 (register-map.md): MBAP header,
 * function code 0x03, starting address and quantity, all big-endian. Built
 * here because the sim barrel exports only the decoders.
 */
export function encodeFc03Request(
  transactionId: number,
  offset: number,
  quantity: number,
): Uint8Array {
  const bytes = new Uint8Array(12);
  const view = new DataView(bytes.buffer);
  view.setUint16(0, transactionId & 0xffff, false);
  view.setUint16(2, 0, false);
  view.setUint16(4, 6, false);
  view.setUint8(6, 1);
  view.setUint8(7, 0x03);
  view.setUint16(8, offset, false);
  view.setUint16(10, quantity, false);
  return bytes;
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
