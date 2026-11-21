import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { decodeRequest, decodeResponse } from '../modbus/codec';
import type { RegisterBlock } from '../modbus/frames';
import { poll } from './poller';

const registersArb: fc.Arbitrary<RegisterBlock> = fc.tuple(
  fc.integer({ min: 0, max: 600 }),
  fc.integer({ min: 0, max: 2000 }),
  fc.integer({ min: 0, max: 1500 }),
  fc.integer({ min: 0, max: 15 }),
  fc.integer({ min: 0, max: 5000 }),
);

describe('P6 historian samples come from the retained response bytes', () => {
  it('matches every sample to the decoded response and keeps one decodable wire-tap record', () => {
    fc.assert(
      fc.property(
        registersArb,
        fc.integer({ min: -28_800, max: 900 }),
        fc.integer({ min: 1, max: 0xffff }),
        fc.constantFrom('window' as const, 'trend' as const),
        (registers, t, txId, kind) => {
          const { entries, wireTap } = poll(registers, t, txId, kind);

          const req = decodeRequest(wireTap.request);
          expect(req.ok).toBe(true);
          if (req.ok) {
            expect(req.value).toEqual({
              kind: 'request',
              transactionId: txId,
              unitId: 1,
              startAddress: 0,
              quantity: 5,
            });
          }
          const res = decodeResponse(wireTap.response);
          expect(res.ok).toBe(true);
          if (!res.ok || res.value.kind !== 'response') {
            throw new Error('expected a decodable response');
          }
          const values = res.value.values;
          expect(res.value.transactionId).toBe(txId);
          expect(values).toEqual([...registers]);
          expect(wireTap.t).toBe(t);
          expect(wireTap.transactionId).toBe(txId);

          if (kind === 'window') {
            expect(entries).toHaveLength(5);
            expect(entries.map((e) => e.kind)).toEqual(Array(5).fill('sample'));
            entries.forEach((e, i) => {
              expect(e.raw).toBe(values[i]);
              expect(e.t).toBe(t);
            });
            expect(
              entries.map((e) => (e.kind === 'sample' ? e.code : '')),
            ).toEqual(['CUR', 'TMP', 'SPD', 'STS', 'VIB']);
          } else {
            expect(entries).toHaveLength(2);
            expect(entries.map((e) => e.kind)).toEqual(['trend', 'trend']);
            expect(
              entries.map((e) => (e.kind === 'trend' ? e.code : '')),
            ).toEqual(['TMP', 'VIB']);
            expect(entries[0]?.raw).toBe(values[1]);
            expect(entries[1]?.raw).toBe(values[4]);
          }
        },
      ),
    );
  });
});
