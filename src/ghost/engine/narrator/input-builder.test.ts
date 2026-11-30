import { describe, expect, it, vi } from 'vitest';
import type { Witness } from '../../sim';
import { CASE_1_ENGINE } from '../case-1';
import { check } from '../checker/check';
import { defaultLedger } from '../test-support/ledgers';
import { WITNESSES } from '../witnesses';
import { buildNarratorInput, mandatoryEntries } from './input-builder';
import type { NarrateRequest, NarratorInput } from './types';

vi.setConfig({ testTimeout: 300_000 });

const ledger = defaultLedger();

function req(
  witness: Witness,
  cursor: number,
  over: Partial<NarrateRequest> = {},
): NarrateRequest {
  return {
    caseId: 'case-1',
    witness,
    cursor,
    pins: [],
    question: { intent: 'observe' },
    verdict: null,
    ...over,
  };
}

function build(r: NarrateRequest): NarratorInput {
  const out = buildNarratorInput(ledger, CASE_1_ENGINE, r, 'narrator-v1');
  if (!out.ok) throw new Error(JSON.stringify(out.error));
  return out.value;
}

const ids = (i: NarratorInput): string[] => i.evidence.map((e) => e.id);

describe('buildNarratorInput on the default seed', () => {
  it('keeps the Belt key samples and the last ten samples at 900', () => {
    const got = ids(build(req('belt', 900)));
    expect(got).toContain('EV-SPD-015610');
    expect(got).toContain('EV-SPD-015611');
    expect(got).toHaveLength(12);
    const recent = ledger.entries
      .filter((e) => e.witness === 'belt' && e.kind === 'sample' && e.t >= 891)
      .map((e) => e.id);
    expect(recent).toHaveLength(10);
    for (const id of recent) expect(got).toContain(id);
  });

  it('keeps the Stator context, peak and last in-band samples at 900', () => {
    const input = build(req('stator', 900));
    const got = ids(input);
    expect(got.some((id) => id.startsWith('EV-TRD-TMP-'))).toBe(true);
    expect(got).toContain('EV-TMP-015642');
    expect(got).toContain('EV-TMP-015643');
  });

  it.each([0, 900])(
    'gives the Bearing its lowest and highest trend entries at %i',
    (cursor) => {
      const h2 = check(ledger, {
        hypothesis: 'H2-bearing',
        pins: [],
        cursor: 0,
      });
      if (!h2.ok) throw new Error('check failed');
      const trendIds = h2.value.contradictingIds.filter((id) =>
        id.startsWith('EV-TRD-VIB-'),
      );
      expect(trendIds.length).toBeGreaterThan(0);
      const got = ids(build(req('bearing', cursor)));
      for (const id of trendIds) expect(got).toContain(id);
    },
  );

  it('the largest mandatory set over all witnesses and cursors fits the bound', () => {
    let max = 0;
    let who = '';
    for (let cursor = 0; cursor <= 900; cursor++) {
      const visible = ledger.visibleAt(cursor);
      for (const w of WITNESSES) {
        const own = visible.filter((e) => e.witness === w);
        const n = mandatoryEntries(own, w, CASE_1_ENGINE.bands).length;
        if (n > max) {
          max = n;
          who = `${w}@${cursor}`;
        }
      }
    }
    expect(max, who).toBeLessThanOrEqual(12);
    expect(max).toBe(9);
  });

  it('puts pinned entries of other witnesses in pinned only', () => {
    const input = build(req('belt', 400, { pins: ['EV-CUR-015621'] }));
    expect(input.pinned.map((e) => e.id)).toEqual(['EV-CUR-015621']);
    expect(ids(input)).not.toContain('EV-CUR-015621');
  });
});

describe('buildNarratorInput errors and shape', () => {
  it('rejects unknown and future pins with the same message', () => {
    const unknown = buildNarratorInput(
      ledger,
      CASE_1_ENGINE,
      req('belt', 400, { pins: ['EV-SPD-999999'] }),
      'narrator-v1',
    );
    const future = buildNarratorInput(
      ledger,
      CASE_1_ENGINE,
      req('belt', 100, { pins: ['EV-SPD-015611'] }),
      'narrator-v1',
    );
    expect(unknown.ok || future.ok).toBe(false);
    if (!unknown.ok && !future.ok) {
      expect(unknown.error.code).toBe('BAD_PINS');
      expect(unknown.error.message).toBe(future.error.message);
    }
  });

  it('rejects a 201-character question and an empty one', () => {
    for (const text of ['a'.repeat(201), '   ', '\u0000\u0007']) {
      const out = buildNarratorInput(
        ledger,
        CASE_1_ENGINE,
        req('belt', 400, { question: { text } }),
        'narrator-v1',
      );
      expect(out.ok).toBe(false);
      if (!out.ok) expect(out.error.code).toBe('BAD_QUESTION');
    }
  });

  it('removes control characters, collapses whitespace, and classifies', () => {
    const input = build(
      req('belt', 400, {
        question: { text: '  Why\u0000  did\tit \n stop?  ' },
      }),
    );
    expect(input.questionText).toBe('Why did it stop?');
    expect(input.intent).toBe('cause');
  });

  it('treats a future accusation as no verdict', () => {
    const future = build(
      req('belt', 380, {
        verdict: {
          hypothesis: 'H3-jam',
          verdict: 'supported',
          accusationCursor: 381,
        },
      }),
    );
    expect(future.verdict).toBeNull();
    const now = build(
      req('belt', 381, {
        verdict: {
          hypothesis: 'H3-jam',
          verdict: 'supported',
          accusationCursor: 381,
        },
      }),
    );
    expect(now.verdict).toEqual({ hypothesis: 'H3-jam', verdict: 'supported' });
  });

  it('rejects bad cursor, witness and case', () => {
    for (const r of [
      req('belt', -1),
      req('belt', 901),
      req('belt', 1.5),
      req('nobody' as Witness, 10),
      { ...req('belt', 10), caseId: 'case-9' as 'case-1' },
    ]) {
      expect(
        buildNarratorInput(ledger, CASE_1_ENGINE, r, 'narrator-v1').ok,
      ).toBe(false);
    }
  });

  it('serializes without raw or t keys', () => {
    const json = JSON.stringify(
      build(req('belt', 900, { pins: ['EV-CUR-015621'] })),
    );
    expect(json).not.toMatch(/"raw"|"t":/);
  });
});
