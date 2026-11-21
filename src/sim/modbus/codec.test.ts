import { describe, expect, it } from 'vitest';
import {
  decodeRequest,
  decodeResponse,
  encodeException,
  encodeRequest,
  encodeResponse,
  toHex,
} from './codec';
import { ModbusEncodeError } from './errors';

function bytes(hex: string): Uint8Array {
  return Uint8Array.from(hex.split(' ').map((h) => parseInt(h, 16)));
}

describe('modbus encoding', () => {
  it('encodes the design example request', () => {
    const out = encodeRequest({
      kind: 'request',
      transactionId: 1,
      unitId: 1,
      startAddress: 0,
      quantity: 5,
    });
    expect(toHex(out)).toBe('00 01 00 00 00 06 01 03 00 00 00 05');
  });

  it('encodes a response', () => {
    const out = encodeResponse({
      kind: 'response',
      transactionId: 1,
      unitId: 1,
      values: [390, 675, 1103, 3, 210],
    });
    expect(toHex(out)).toBe(
      '00 01 00 00 00 0d 01 03 0a 01 86 02 a3 04 4f 00 03 00 d2',
    );
  });

  it('encodes an exception', () => {
    const out = encodeException({
      kind: 'exception',
      transactionId: 1,
      unitId: 1,
      functionCode: 0x03,
      exceptionCode: 0x02,
    });
    expect(toHex(out)).toBe('00 01 00 00 00 03 01 83 02');
  });

  it('sets the exception function code to the request function code OR 0x80', () => {
    const out = encodeException({
      kind: 'exception',
      transactionId: 1,
      unitId: 1,
      functionCode: 0x06,
      exceptionCode: 0x01,
    });
    expect(toHex(out)).toBe('00 01 00 00 00 03 01 86 01');
    expect(() =>
      encodeException({
        kind: 'exception',
        transactionId: 1,
        unitId: 1,
        functionCode: 0x83,
        exceptionCode: 0x01,
      }),
    ).toThrow(ModbusEncodeError);
  });

  it('throws ModbusEncodeError on invalid input', () => {
    const base = {
      kind: 'request',
      transactionId: 1,
      unitId: 1,
      startAddress: 0,
      quantity: 5,
    } as const;
    expect(() => encodeRequest({ ...base, transactionId: 70000 })).toThrow(
      ModbusEncodeError,
    );
    expect(() => encodeRequest({ ...base, unitId: 256 })).toThrow(
      ModbusEncodeError,
    );
    expect(() => encodeRequest({ ...base, quantity: 0 })).toThrow(
      ModbusEncodeError,
    );
    expect(() =>
      encodeRequest({ ...base, startAddress: 0xffff, quantity: 2 }),
    ).toThrow(ModbusEncodeError);
    expect(() =>
      encodeResponse({
        kind: 'response',
        transactionId: 1,
        unitId: 1,
        values: [65536],
      }),
    ).toThrow(ModbusEncodeError);
    expect(() =>
      encodeResponse({
        kind: 'response',
        transactionId: 1,
        unitId: 1,
        values: [],
      }),
    ).toThrow(ModbusEncodeError);
  });
});

describe('modbus decoding', () => {
  it('decodes the design example request', () => {
    const r = decodeRequest(bytes('00 01 00 00 00 06 01 03 00 00 00 05'));
    expect(r).toEqual({
      ok: true,
      value: {
        kind: 'request',
        transactionId: 1,
        unitId: 1,
        startAddress: 0,
        quantity: 5,
      },
    });
  });

  it('decodes a response and an exception', () => {
    const res = decodeResponse(
      bytes('00 01 00 00 00 0d 01 03 0a 01 86 02 a3 04 4f 00 03 00 d2'),
    );
    expect(res.ok && res.value.kind === 'response' && res.value.values).toEqual(
      [390, 675, 1103, 3, 210],
    );
    const ex = decodeResponse(bytes('00 01 00 00 00 03 01 83 02'));
    expect(ex.ok && ex.value).toEqual({
      kind: 'exception',
      transactionId: 1,
      unitId: 1,
      functionCode: 3,
      exceptionCode: 2,
    });
  });

  it('decodes an exception for another function code (0x86 -> FC 0x06)', () => {
    const ex = decodeResponse(bytes('00 09 00 00 00 03 01 86 01'));
    expect(ex).toEqual({
      ok: true,
      value: {
        kind: 'exception',
        transactionId: 9,
        unitId: 1,
        functionCode: 6,
        exceptionCode: 1,
      },
    });
  });

  it('rejects a truncated header', () => {
    const r = decodeRequest(bytes('00 01 00 00 00'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('TOO_SHORT');
  });

  it('rejects a length mismatch with a descriptive message', () => {
    const r = decodeRequest(bytes('00 01 00 00 00 06 01 03 00 00'));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe('LENGTH_MISMATCH');
      expect(r.error.message).toBe('MBAP length 6 but 4 bytes follow');
      expect(r.error.offset).toBe(4);
    }
  });

  it('rejects a bad protocol ID', () => {
    const r = decodeRequest(bytes('00 01 00 01 00 06 01 03 00 00 00 05'));
    expect(!r.ok && r.error.code).toBe('BAD_PROTOCOL_ID');
  });

  it('rejects a wrong function code', () => {
    const r = decodeRequest(bytes('00 01 00 00 00 06 01 04 00 00 00 05'));
    expect(!r.ok && r.error.code).toBe('UNSUPPORTED_FUNCTION');
    const s = decodeResponse(bytes('00 01 00 00 00 05 01 04 02 00 01'));
    expect(!s.ok && s.error.code).toBe('UNSUPPORTED_FUNCTION');
  });

  it('rejects quantity 0 and 126', () => {
    const zero = decodeRequest(bytes('00 01 00 00 00 06 01 03 00 00 00 00'));
    expect(!zero.ok && zero.error.code).toBe('BAD_QUANTITY');
    const big = decodeRequest(bytes('00 01 00 00 00 06 01 03 00 00 00 7e'));
    expect(!big.ok && big.error.code).toBe('BAD_QUANTITY');
  });

  it('rejects a byte count mismatch', () => {
    const r = decodeResponse(bytes('00 01 00 00 00 05 01 03 04 00 01'));
    expect(!r.ok && r.error.code).toBe('BAD_BYTE_COUNT');
  });

  it('rejects a bad exception code', () => {
    const r = decodeResponse(bytes('00 01 00 00 00 03 01 83 09'));
    expect(!r.ok && r.error.code).toBe('BAD_EXCEPTION_CODE');
  });
});
