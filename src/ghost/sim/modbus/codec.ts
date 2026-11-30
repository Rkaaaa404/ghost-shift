import { ModbusEncodeError } from './errors';
import type { ModbusDecodeError, ModbusDecodeErrorCode } from './errors';
import type {
  Fc03Exception,
  Fc03Request,
  Fc03Response,
  Result,
} from './frames';

const FC_READ_HOLDING = 0x03;
const EXCEPTION_FLAG = 0x80;
const MBAP_LEN = 7;
const MAX_QUANTITY = 125;

function isUint(n: number, max: number): boolean {
  return Number.isInteger(n) && n >= 0 && n <= max;
}

function assertUint16(n: number, field: string): void {
  if (!isUint(n, 0xffff)) {
    throw new ModbusEncodeError(
      'NOT_UINT16',
      `${field} must be a uint16, got ${n}`,
    );
  }
}

function assertUint8(n: number, field: string): void {
  if (!isUint(n, 0xff)) {
    throw new ModbusEncodeError(
      'NOT_UINT8',
      `${field} must be a uint8, got ${n}`,
    );
  }
}

function writeMbap(
  view: DataView,
  transactionId: number,
  followingBytes: number,
  unitId: number,
): void {
  view.setUint16(0, transactionId, false);
  view.setUint16(2, 0, false);
  view.setUint16(4, followingBytes, false);
  view.setUint8(6, unitId);
}

export function encodeRequest(req: Fc03Request): Uint8Array {
  assertUint16(req.transactionId, 'transactionId');
  assertUint8(req.unitId, 'unitId');
  assertUint16(req.startAddress, 'startAddress');
  assertUint16(req.quantity, 'quantity');
  if (req.quantity < 1 || req.quantity > MAX_QUANTITY) {
    throw new ModbusEncodeError(
      'BAD_QUANTITY',
      `quantity must be 1-125, got ${req.quantity}`,
    );
  }
  if (req.startAddress + req.quantity - 1 > 0xffff) {
    throw new ModbusEncodeError(
      'ADDRESS_OVERFLOW',
      'address range exceeds 0xFFFF',
    );
  }
  const bytes = new Uint8Array(12);
  const view = new DataView(bytes.buffer);
  writeMbap(view, req.transactionId, 6, req.unitId);
  view.setUint8(7, FC_READ_HOLDING);
  view.setUint16(8, req.startAddress, false);
  view.setUint16(10, req.quantity, false);
  return bytes;
}

export function encodeResponse(res: Fc03Response): Uint8Array {
  assertUint16(res.transactionId, 'transactionId');
  assertUint8(res.unitId, 'unitId');
  const n = res.values.length;
  if (n < 1 || n > MAX_QUANTITY) {
    throw new ModbusEncodeError(
      'BAD_QUANTITY',
      `value count must be 1-125, got ${n}`,
    );
  }
  res.values.forEach((v, i) => assertUint16(v, `values[${i}]`));
  const bytes = new Uint8Array(9 + 2 * n);
  const view = new DataView(bytes.buffer);
  writeMbap(view, res.transactionId, 3 + 2 * n, res.unitId);
  view.setUint8(7, FC_READ_HOLDING);
  view.setUint8(8, 2 * n);
  res.values.forEach((v, i) => view.setUint16(9 + 2 * i, v, false));
  return bytes;
}

export function encodeException(ex: Fc03Exception): Uint8Array {
  assertUint16(ex.transactionId, 'transactionId');
  assertUint8(ex.unitId, 'unitId');
  assertUint8(ex.exceptionCode, 'exceptionCode');
  if (!isUint(ex.functionCode, 0x7f)) {
    throw new ModbusEncodeError(
      'NOT_UINT8',
      `functionCode must be 0-0x7f, got ${ex.functionCode}`,
    );
  }
  const bytes = new Uint8Array(9);
  const view = new DataView(bytes.buffer);
  writeMbap(view, ex.transactionId, 3, ex.unitId);
  view.setUint8(7, ex.functionCode | EXCEPTION_FLAG);
  view.setUint8(8, ex.exceptionCode);
  return bytes;
}

export function toHex(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (const b of bytes) {
    parts.push(b < 16 ? `0${b.toString(16)}` : b.toString(16));
  }
  return parts.join(' ');
}

function fail<T>(
  code: ModbusDecodeErrorCode,
  message: string,
  offset: number,
): Result<T, ModbusDecodeError> {
  return { ok: false, error: { code, message, offset } };
}

/** Shared MBAP + function-code checks. Returns an error or null. */
function checkMbap(bytes: Uint8Array): ModbusDecodeError | null {
  if (bytes.length < MBAP_LEN + 1) {
    return {
      code: 'TOO_SHORT',
      message: `Frame has ${bytes.length} bytes, need at least ${MBAP_LEN + 1}`,
      offset: 0,
    };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const protocolId = view.getUint16(2, false);
  if (protocolId !== 0) {
    return {
      code: 'BAD_PROTOCOL_ID',
      message: `Protocol ID 0x${protocolId.toString(16).padStart(4, '0')} is not 0x0000`,
      offset: 2,
    };
  }
  const length = view.getUint16(4, false);
  const following = bytes.length - 6;
  if (length !== following) {
    return {
      code: 'LENGTH_MISMATCH',
      message: `MBAP length ${length} but ${following} bytes follow`,
      offset: 4,
    };
  }
  return null;
}

export function decodeRequest(
  bytes: Uint8Array,
): Result<Fc03Request, ModbusDecodeError> {
  const header = checkMbap(bytes);
  if (header) return { ok: false, error: header };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fc = view.getUint8(7);
  if (fc !== FC_READ_HOLDING) {
    return fail(
      'UNSUPPORTED_FUNCTION',
      `Function code 0x${fc.toString(16)} is not 0x03`,
      7,
    );
  }
  if (bytes.length !== 12) {
    return bytes.length < 12
      ? fail('TOO_SHORT', `Request has ${bytes.length} bytes, need 12`, 8)
      : fail(
          'LENGTH_MISMATCH',
          `MBAP length ${bytes.length - 6} but a request needs 6`,
          4,
        );
  }
  const startAddress = view.getUint16(8, false);
  const quantity = view.getUint16(10, false);
  if (quantity < 1 || quantity > MAX_QUANTITY) {
    return fail('BAD_QUANTITY', `Quantity ${quantity} is outside 1-125`, 10);
  }
  if (startAddress + quantity - 1 > 0xffff) {
    return fail('ADDRESS_OVERFLOW', 'Address range exceeds 0xFFFF', 8);
  }
  return {
    ok: true,
    value: {
      kind: 'request',
      transactionId: view.getUint16(0, false),
      unitId: view.getUint8(6),
      startAddress,
      quantity,
    },
  };
}

export function decodeResponse(
  bytes: Uint8Array,
): Result<Fc03Response | Fc03Exception, ModbusDecodeError> {
  const header = checkMbap(bytes);
  if (header) return { ok: false, error: header };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fc = view.getUint8(7);
  const transactionId = view.getUint16(0, false);
  const unitId = view.getUint8(6);

  if (fc >= EXCEPTION_FLAG) {
    if (bytes.length < 9) {
      return fail(
        'TOO_SHORT',
        `Exception has ${bytes.length} bytes, need 9`,
        8,
      );
    }
    if (bytes.length > 9) {
      return fail(
        'LENGTH_MISMATCH',
        `MBAP length ${bytes.length - 6} but an exception needs 3`,
        4,
      );
    }
    const code = view.getUint8(8);
    if (code < 1 || code > 4) {
      return fail('BAD_EXCEPTION_CODE', `Exception code ${code} is not 1-4`, 8);
    }
    return {
      ok: true,
      value: {
        kind: 'exception',
        transactionId,
        unitId,
        functionCode: fc & 0x7f,
        exceptionCode: code as 1 | 2 | 3 | 4,
      },
    };
  }

  if (fc !== FC_READ_HOLDING) {
    return fail(
      'UNSUPPORTED_FUNCTION',
      `Function code 0x${fc.toString(16)} is not 0x03`,
      7,
    );
  }
  if (bytes.length < 9) {
    return fail(
      'TOO_SHORT',
      `Response has ${bytes.length} bytes, need at least 9`,
      8,
    );
  }
  const byteCount = view.getUint8(8);
  const actual = bytes.length - 9;
  if (byteCount !== actual || byteCount % 2 !== 0) {
    return fail(
      'BAD_BYTE_COUNT',
      `Byte count ${byteCount} but ${actual} data bytes follow`,
      8,
    );
  }
  const quantity = byteCount / 2;
  if (quantity < 1 || quantity > MAX_QUANTITY) {
    return fail(
      'BAD_QUANTITY',
      `Register count ${quantity} is outside 1-125`,
      8,
    );
  }
  const values: number[] = [];
  for (let i = 0; i < quantity; i++)
    values.push(view.getUint16(9 + 2 * i, false));
  return {
    ok: true,
    value: { kind: 'response', transactionId, unitId, values },
  };
}
