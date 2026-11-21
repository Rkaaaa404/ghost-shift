import { encodeException, encodeResponse } from './codec';
import type { RegisterBlock } from './frames';

const UNIT_ID = 1;
const LAST_OFFSET = 4;

/**
 * Serves one FC03 request against the register block.
 * Returns null (no reply) when the MBAP header is unreadable or the unit ID is not 1.
 */
export function serveFc03(
  registers: RegisterBlock,
  request: Uint8Array,
): Uint8Array | null {
  if (request.length < 8) return null;
  const view = new DataView(
    request.buffer,
    request.byteOffset,
    request.byteLength,
  );
  if (view.getUint16(2, false) !== 0) return null;
  const unitId = view.getUint8(6);
  if (unitId !== UNIT_ID) return null;
  const transactionId = view.getUint16(0, false);

  const requestFc = view.getUint8(7);
  const exception = (exceptionCode: 1 | 2 | 3): Uint8Array =>
    encodeException({
      kind: 'exception',
      transactionId,
      unitId,
      functionCode: requestFc & 0x7f,
      exceptionCode,
    });

  if (requestFc !== 0x03) return exception(0x01);
  if (request.length < 12) return exception(0x03);
  const start = view.getUint16(8, false);
  const quantity = view.getUint16(10, false);
  if (quantity < 1 || quantity > 125) return exception(0x03);
  if (start + quantity - 1 > LAST_OFFSET) return exception(0x02);
  return encodeResponse({
    kind: 'response',
    transactionId,
    unitId,
    values: registers.slice(start, start + quantity),
  });
}
