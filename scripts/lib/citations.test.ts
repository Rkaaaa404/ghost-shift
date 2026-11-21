import { describe, expect, it } from 'vitest';
import { defaultLedger } from '../../src/engine/test-support/ledgers';
import { citationViolations } from './citations';
import type { CitationContext } from './citations';

const ledger = defaultLedger();
const ctx = (over: Partial<CitationContext> = {}): CitationContext => ({
  ledger,
  cursor: 380,
  witness: 'belt',
  pins: new Set(),
  ...over,
});
const response = (...claims: { text: string; evidence_ids: string[] }[]) =>
  JSON.stringify({ claims, unsupported: false });

describe('citationViolations', () => {
  it('accepts a clean response', () => {
    const out = response({ text: 'x', evidence_ids: ['EV-SPD-015610'] });
    expect(citationViolations(out, ctx())).toEqual([]);
  });

  it('flags an uncited claim (check 1)', () => {
    const out = response({ text: 'x', evidence_ids: [] });
    expect(citationViolations(out, ctx())).toEqual([
      { check: 1, claimIndex: 0 },
    ]);
  });

  it('flags an unknown ID (check 2)', () => {
    const out = response({ text: 'x', evidence_ids: ['EV-SPD-999999'] });
    expect(citationViolations(out, ctx())).toEqual([
      { check: 2, claimIndex: 0, id: 'EV-SPD-999999' },
    ]);
  });

  it('flags a future ID (check 2), also when it only appears in the text', () => {
    const cited = response({ text: 'x', evidence_ids: ['EV-SPD-015621'] });
    expect(citationViolations(cited, ctx())[0]).toMatchObject({ check: 2 });
    const inText = response({
      text: 'see EV-SPD-015621',
      evidence_ids: ['EV-SPD-015610'],
    });
    expect(citationViolations(inText, ctx())).toEqual([
      { check: 2, claimIndex: 0, id: 'EV-SPD-015621' },
    ]);
  });

  it("flags another witness's unpinned ID (check 3) and accepts it once pinned", () => {
    const out = response({ text: 'x', evidence_ids: ['EV-CUR-015610'] });
    expect(citationViolations(out, ctx())).toEqual([
      { check: 3, claimIndex: 0, id: 'EV-CUR-015610' },
    ]);
    expect(
      citationViolations(out, ctx({ pins: new Set(['EV-CUR-015610']) })),
    ).toEqual([]);
  });

  it('reports the claim index', () => {
    const out = response(
      { text: 'x', evidence_ids: ['EV-SPD-015610'] },
      { text: 'y', evidence_ids: [] },
    );
    expect(citationViolations(out, ctx())).toEqual([
      { check: 1, claimIndex: 1 },
    ]);
  });

  it('accepts parsed values and gives nothing for unparseable output', () => {
    expect(
      citationViolations({ claims: [{ text: 'x', evidence_ids: [] }] }, ctx()),
    ).toHaveLength(1);
    expect(citationViolations('not json', ctx())).toEqual([]);
    expect(citationViolations('{"claims":"no"}', ctx())).toEqual([]);
    expect(citationViolations(null, ctx())).toEqual([]);
  });
});
