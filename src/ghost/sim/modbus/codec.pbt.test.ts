import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  decodeRequest,
  decodeResponse,
  encodeException,
  encodeRequest,
  encodeResponse,
} from './codec';
import type { Fc03Exception, Fc03Request, Fc03Response } from './frames';

const u16 = fc.integer({ min: 0, max: 0xffff });
const u8 = fc.integer({ min: 0, max: 0xff });

const requestArb: fc.Arbitrary<Fc03Request> = fc
  .record({
    transactionId: u16,
    unitId: u8,
    quantity: fc.integer({ min: 1, max: 125 }),
  })
  .chain((r) =>
    fc
      .integer({ min: 0, max: 0xffff - r.quantity + 1 })
      .map((startAddress) => ({
        kind: 'request' as const,
        ...r,
        startAddress,
      })),
  );

const responseArb: fc.Arbitrary<Fc03Response> = fc.record({
  kind: fc.constant('response' as const),
  transactionId: u16,
  unitId: u8,
  values: fc.array(u16, { minLength: 1, maxLength: 125 }),
});

const exceptionArb: fc.Arbitrary<Fc03Exception> = fc.record({
  kind: fc.constant('exception' as const),
  transactionId: u16,
  unitId: u8,
  functionCode: fc.integer({ min: 0, max: 0x7f }),
  exceptionCode: fc.constantFrom(
    0x01 as const,
    0x02 as const,
    0x03 as const,
    0x04 as const,
  ),
});

describe('P3 codec round trip', () => {
  it('request', () => {
    fc.assert(
      fc.property(requestArb, (req) => {
        expect(decodeRequest(encodeRequest(req))).toEqual({
          ok: true,
          value: req,
        });
      }),
    );
  });

  it('response', () => {
    fc.assert(
      fc.property(responseArb, (res) => {
        expect(decodeResponse(encodeResponse(res))).toEqual({
          ok: true,
          value: res,
        });
      }),
    );
  });

  it('exception', () => {
    fc.assert(
      fc.property(exceptionArb, (ex) => {
        expect(decodeResponse(encodeException(ex))).toEqual({
          ok: true,
          value: ex,
        });
      }),
    );
  });
});

describe('P4 malformed frames', () => {
  it('truncation is rejected with TOO_SHORT or LENGTH_MISMATCH', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          requestArb.map(encodeRequest),
          responseArb.map(encodeResponse),
        ),
        fc.nat(),
        fc.boolean(),
        (frame, cut, asRequest) => {
          const keep = cut % frame.length; // 0 .. length-1, always a strict prefix
          const prefix = frame.slice(0, keep);
          const result = asRequest
            ? decodeRequest(prefix)
            : decodeResponse(prefix);
          expect(result.ok).toBe(false);
          if (!result.ok) {
            expect(result.error.code).toBe(
              keep < 8 ? 'TOO_SHORT' : 'LENGTH_MISMATCH',
            );
          }
        },
      ),
    );
  });

  it('a non-zero protocol ID is rejected', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          requestArb.map(encodeRequest),
          responseArb.map(encodeResponse),
        ),
        fc.integer({ min: 1, max: 0xffff }),
        (frame, pid) => {
          const f = frame.slice();
          f[2] = pid >> 8;
          f[3] = pid & 0xff;
          for (const result of [decodeRequest(f), decodeResponse(f)]) {
            expect(!result.ok && result.error.code).toBe('BAD_PROTOCOL_ID');
          }
        },
      ),
    );
  });

  it('a wrong MBAP length is rejected', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          requestArb.map(encodeRequest),
          responseArb.map(encodeResponse),
        ),
        u16,
        (frame, len) => {
          fc.pre(len !== frame.length - 6);
          const f = frame.slice();
          f[4] = len >> 8;
          f[5] = len & 0xff;
          for (const result of [decodeRequest(f), decodeResponse(f)]) {
            expect(!result.ok && result.error.code).toBe('LENGTH_MISMATCH');
          }
        },
      ),
    );
  });

  it('a wrong function code is rejected', () => {
    fc.assert(
      fc.property(requestArb, responseArb, u8, (req, res, fc_) => {
        fc.pre(fc_ !== 0x03);
        const rq = encodeRequest(req);
        rq[7] = fc_;
        const rs = encodeResponse(res);
        rs[7] = fc_;
        const requestResult = decodeRequest(rq);
        expect(!requestResult.ok && requestResult.error.code).toBe(
          'UNSUPPORTED_FUNCTION',
        );
        fc.pre(fc_ < 0x80);
        const responseResult = decodeResponse(rs);
        expect(!responseResult.ok && responseResult.error.code).toBe(
          'UNSUPPORTED_FUNCTION',
        );
      }),
    );
  });

  it('a request quantity outside 1-125 is rejected', () => {
    fc.assert(
      fc.property(
        requestArb,
        fc.oneof(fc.constant(0), fc.integer({ min: 126, max: 0xffff })),
        (req, q) => {
          const f = encodeRequest(req);
          f[10] = q >> 8;
          f[11] = q & 0xff;
          const result = decodeRequest(f);
          expect(!result.ok && result.error.code).toBe('BAD_QUANTITY');
        },
      ),
    );
  });

  it('a wrong response byte count is rejected', () => {
    fc.assert(
      fc.property(responseArb, u8, (res, bc) => {
        fc.pre(bc !== res.values.length * 2);
        const f = encodeResponse(res);
        f[8] = bc;
        const result = decodeResponse(f);
        expect(!result.ok && result.error.code).toBe('BAD_BYTE_COUNT');
      }),
    );
  });

  it('an exception code outside 1-4 is rejected', () => {
    fc.assert(
      fc.property(exceptionArb, u8, (ex, code) => {
        fc.pre(code < 1 || code > 4);
        const f = encodeException(ex);
        f[8] = code;
        const result = decodeResponse(f);
        expect(!result.ok && result.error.code).toBe('BAD_EXCEPTION_CODE');
      }),
    );
  });

  it('arbitrary bytes never throw', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 300 }), (data) => {
        expect(() => decodeRequest(data)).not.toThrow();
        expect(() => decodeResponse(data)).not.toThrow();
      }),
    );
  });
});
