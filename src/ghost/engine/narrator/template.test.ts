import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { CASE_1_ENGINE } from '../case-1';
import { defaultLedger } from '../test-support/ledgers';
import { containsBlockedTerm } from './blocked-terms';
import { templateTestimony } from './template';
import { validateResponse } from './validator';

vi.setConfig({ testTimeout: 300_000 });

const ledger = defaultLedger();

function ctx(
  witness: Parameters<typeof templateTestimony>[2],
  cursor: number,
  supportedState = false,
) {
  return { ledger, cursor, witness, pins: new Set<string>(), supportedState };
}

describe('templateTestimony', () => {
  it('The Belt timeline at 380 cites both samples and the 1-second difference', () => {
    const r = templateTestimony(
      ledger,
      CASE_1_ENGINE,
      'belt',
      380,
      [],
      'timeline',
      false,
    );
    const claim = r.claims[0];
    expect(claim?.evidence_ids).toEqual(['EV-SPD-015610', 'EV-SPD-015611']);
    expect(claim?.text).toContain('1 seconds later');
    expect(validateResponse(r, ctx('belt', 380)).ok).toBe(true);
  });

  it('The Logbook at 605 lists the three alarms', () => {
    const r = templateTestimony(
      ledger,
      CASE_1_ENGINE,
      'logbook',
      605,
      [],
      'observe',
      false,
    );
    const ids = r.claims.flatMap((c) => c.evidence_ids);
    for (const id of ['EV-ALM-1', 'EV-ALM-2', 'EV-ALM-3'])
      expect(ids).toContain(id);
    expect(r.claims.length).toBeLessThanOrEqual(4);
    expect(validateResponse(r, ctx('logbook', 605)).ok).toBe(true);
  });

  it('The Night Watch at 700 quotes both notes verbatim', () => {
    const r = templateTestimony(
      ledger,
      CASE_1_ENGINE,
      'night-watch',
      700,
      [],
      'observe',
      false,
    );
    const text = r.claims.map((c) => c.text).join('\n');
    expect(text).toContain('"rattle near line 3 guide rail."');
    expect(text).toContain('"Line 3 down. Overtemp trip. Motor again?"');
    expect(r.claims.flatMap((c) => c.evidence_ids)).toEqual(
      expect.arrayContaining(['EV-NOTE-2', 'EV-NOTE-3']),
    );
    expect(validateResponse(r, ctx('night-watch', 700)).ok).toBe(true);
  });

  it('sets unsupported by intent and supported state', () => {
    const t = (
      intent: Parameters<typeof templateTestimony>[5],
      supported: boolean,
    ) =>
      templateTestimony(
        ledger,
        CASE_1_ENGINE,
        'belt',
        380,
        [],
        intent,
        supported,
      ).unsupported;
    expect(t('cause', false)).toBe(true);
    expect(t('cause', true)).toBe(false);
    expect(t('accuse', false)).toBe(true);
    expect(t('observe', false)).toBe(false);
    expect(t('other', true)).toBe(true);
    expect(t('other', false)).toBe(true);
  });

  it('keeps fixed phrases free of blocked terms', () => {
    const source = readFileSync(
      new URL('./template.ts', import.meta.url),
      'utf8',
    );
    const literals = [...source.matchAll(/`([^`]*)`/g)].map((m) =>
      (m[1] ?? '').replace(/\$\{[^}]*\}/g, ' '),
    );
    expect(literals.length).toBeGreaterThan(5);
    for (const text of literals)
      expect(containsBlockedTerm(text), text).toBe(false);
  });
});
