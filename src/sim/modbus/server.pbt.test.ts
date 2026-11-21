import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { decodeResponse, encodeRequest } from './codec';
import type { RegisterBlock } from './frames';
import { serveFc03 } from './server';

const u16 = fc.integer({ min: 0, max: 0xffff });
const registersArb: fc.Arbitrary<RegisterBlock> = fc.tuple(
  u16,
  u16,
  u16,
  u16,
  u16,
);

describe('P5 serveFc03', () => {
  it('returns exception 0x02 exactly when start + qty - 1 > 4, else the register slice', () => {
    fc.assert(
      fc.property(
        registersArb,
        u16,
        fc.integer({ min: 0, max: 20 }),
        fc.integer({ min: 1, max: 125 }),
        (registers, transactionId, start, quantity) => {
          const request = encodeRequest({
            kind: 'request',
            transactionId,
            unitId: 1,
            startAddress: start,
            quantity,
          });
          const reply = serveFc03(registers, request);
          expect(reply).not.toBeNull();
          const decoded = decodeResponse(reply as Uint8Array);
          expect(decoded.ok).toBe(true);
          if (!decoded.ok) return;
          expect(decoded.value.transactionId).toBe(transactionId);
          if (start + quantity - 1 > 4) {
            expect(decoded.value).toMatchObject({
              kind: 'exception',
              functionCode: 0x03,
              exceptionCode: 0x02,
            });
          } else {
            expect(decoded.value).toMatchObject({
              kind: 'response',
              values: registers.slice(start, start + quantity),
            });
          }
        },
      ),
    );
  });

  it('returns null for another unit ID or an unreadable header', () => {
    fc.assert(
      fc.property(
        registersArb,
        fc.integer({ min: 0, max: 255 }),
        (registers, unitId) => {
          fc.pre(unitId !== 1);
          const request = encodeRequest({
            kind: 'request',
            transactionId: 1,
            unitId,
            startAddress: 0,
            quantity: 5,
          });
          expect(serveFc03(registers, request)).toBeNull();
          expect(serveFc03(registers, request.slice(0, 5))).toBeNull();
        },
      ),
    );
  });

  it('answers FC 0x06 with function code 0x86', () => {
    const registers: RegisterBlock = [1, 2, 3, 4, 5];
    const req = encodeRequest({
      kind: 'request',
      transactionId: 7,
      unitId: 1,
      startAddress: 0,
      quantity: 1,
    });
    req[7] = 0x06;
    const reply = serveFc03(registers, req) as Uint8Array;
    expect(Array.from(reply)).toEqual([0, 7, 0, 0, 0, 3, 1, 0x86, 0x01]);
  });

  it('maps a wrong function to 0x01 and a bad quantity to 0x03', () => {
    const registers: RegisterBlock = [1, 2, 3, 4, 5];
    const wrongFc = encodeRequest({
      kind: 'request',
      transactionId: 7,
      unitId: 1,
      startAddress: 0,
      quantity: 5,
    });
    wrongFc[7] = 0x04;
    const r1 = decodeResponse(serveFc03(registers, wrongFc) as Uint8Array);
    expect(r1.ok && r1.value).toMatchObject({
      kind: 'exception',
      functionCode: 0x04,
      exceptionCode: 0x01,
    });
    // On the wire the exception function code is the request's OR 0x80.
    expect(serveFc03(registers, wrongFc)?.[7]).toBe(0x84);

    const badQty = encodeRequest({
      kind: 'request',
      transactionId: 7,
      unitId: 1,
      startAddress: 0,
      quantity: 5,
    });
    badQty[10] = 0;
    badQty[11] = 0;
    const r2 = decodeResponse(serveFc03(registers, badQty) as Uint8Array);
    expect(r2.ok && r2.value).toMatchObject({
      kind: 'exception',
      functionCode: 0x03,
      exceptionCode: 0x03,
    });
  });
});
