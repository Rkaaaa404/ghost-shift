import { SimError } from '../errors';
import { decodeResponse, encodeRequest } from '../modbus/codec';
import type { RegisterBlock } from '../modbus/frames';
import { serveFc03 } from '../modbus/server';
import {
  REGISTER_BY_CODE,
  WITNESS_BY_CODE,
  type SampleEntry,
  type SignalCode,
  type TrendEntry,
  type WireTapRecord,
} from './evidence';
import { sampleId, trendId } from './ids';
import { sampleSummary, trendSummary } from './summary';

const UNIT_ID = 1;
const REGISTER_COUNT = 5;
const SAMPLE_CODES: readonly SignalCode[] = ['CUR', 'TMP', 'SPD', 'STS', 'VIB'];

export type PollKind = 'window' | 'trend';

export interface PollResult {
  entries: (SampleEntry | TrendEntry)[];
  wireTap: WireTapRecord;
}

/**
 * One historian poll: FC03 read of all five registers through the Modbus server.
 * The only input is the response bytes. Never reads plant or PLC state.
 */
export function poll(
  registers: RegisterBlock,
  t: number,
  transactionId: number,
  kind: PollKind,
): PollResult {
  const request = encodeRequest({
    kind: 'request',
    transactionId,
    unitId: UNIT_ID,
    startAddress: 0,
    quantity: REGISTER_COUNT,
  });
  const response = serveFc03(registers, request);
  if (response === null) {
    throw new SimError(`Modbus server gave no reply to poll ${transactionId}`);
  }
  const decoded = decodeResponse(response);
  if (!decoded.ok) {
    throw new SimError(
      `Poll ${transactionId} response failed to decode: ${decoded.error.message}`,
    );
  }
  const frame = decoded.value;
  if (frame.kind === 'exception') {
    throw new SimError(
      `Poll ${transactionId} got Modbus exception 0x${frame.exceptionCode.toString(16)}`,
    );
  }
  if (
    frame.transactionId !== transactionId ||
    frame.values.length !== REGISTER_COUNT
  ) {
    throw new SimError(`Poll ${transactionId} response does not match request`);
  }

  const entries: (SampleEntry | TrendEntry)[] = [];
  SAMPLE_CODES.forEach((code, offset) => {
    const raw = frame.values[offset] as number;
    if (kind === 'window') {
      entries.push({
        kind: 'sample',
        id: sampleId(code, t),
        t,
        witness: WITNESS_BY_CODE[code],
        code,
        register: REGISTER_BY_CODE[code],
        raw,
        summary: sampleSummary(code, raw),
      });
    } else if (code === 'TMP' || code === 'VIB') {
      entries.push({
        kind: 'trend',
        id: trendId(code, t),
        t,
        witness: WITNESS_BY_CODE[code],
        code,
        register: REGISTER_BY_CODE[code] as 40002 | 40005,
        raw,
        summary: trendSummary(code, raw),
      });
    }
  });
  return { entries, wireTap: { t, transactionId, request, response } };
}
