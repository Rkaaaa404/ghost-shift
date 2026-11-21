import { describe, expect, it } from 'vitest';
import { CASE_1_DEFAULT_SEED } from '../../data/cases/case-1/scenario';
import { decodeResponse, encodeRequest } from '../modbus/codec';
import type { SampleEntry } from '../historian/evidence';
import { createWorkerHandler } from './worker-handler';

function frame(transactionId: number): Uint8Array {
  return encodeRequest({
    kind: 'request',
    transactionId,
    unitId: 1,
    startAddress: 0,
    quantity: 5,
  });
}

const loadMsg = {
  type: 'load',
  caseId: 'case-1',
  seed: CASE_1_DEFAULT_SEED,
} as const;

describe('worker handler', () => {
  it('load returns the ledger entries and wire tap', () => {
    const handle = createWorkerHandler();
    const res = handle(loadMsg);
    expect(res.type).toBe('loaded');
    if (res.type !== 'loaded') return;
    expect(res.entries).toHaveLength(5475);
    expect(res.wireTap.length).toBeGreaterThan(0);
  });

  it('fc03 at t=381 decodes to the same raw values as the t=381 samples', () => {
    const handle = createWorkerHandler();
    const loaded = handle(loadMsg);
    if (loaded.type !== 'loaded') throw new Error('load failed');

    const res = handle({ type: 'fc03', t: 381, frame: frame(7) });
    expect(res.type).toBe('fc03');
    if (res.type !== 'fc03' || res.frame === null) throw new Error('no frame');
    const decoded = decodeResponse(res.frame);
    if (!decoded.ok || decoded.value.kind !== 'response') {
      throw new Error('bad response');
    }

    const samples = loaded.entries.filter(
      (e): e is SampleEntry => e.kind === 'sample' && e.t === 381,
    );
    expect(samples).toHaveLength(5);
    const order = ['CUR', 'TMP', 'SPD', 'STS', 'VIB'] as const;
    order.forEach((code, i) => {
      const sample = samples.find((s) => s.code === code);
      expect(decoded.value.kind === 'response' && decoded.value.values[i]).toBe(
        sample?.raw,
      );
    });
    expect(samples.find((s) => s.code === 'CUR')?.id).toBe('EV-CUR-015621');
  });

  it('t=-1 and t=901 return errors', () => {
    const handle = createWorkerHandler();
    handle(loadMsg);
    expect(handle({ type: 'fc03', t: -1, frame: frame(1) }).type).toBe('error');
    expect(handle({ type: 'fc03', t: 901, frame: frame(1) }).type).toBe(
      'error',
    );
  });

  it('fc03 before load returns an error', () => {
    const handle = createWorkerHandler();
    expect(handle({ type: 'fc03', t: 10, frame: frame(1) }).type).toBe('error');
  });
});
