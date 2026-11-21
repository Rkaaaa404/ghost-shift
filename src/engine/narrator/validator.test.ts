import { describe, expect, it, vi } from 'vitest';
import type { Witness } from '../../sim';
import { defaultLedger } from '../test-support/ledgers';
import { validateResponse } from './validator';
import type { ValidationContext } from './validator';

vi.setConfig({ testTimeout: 300_000 });

const ledger = defaultLedger();

function ctx(
  over: Partial<ValidationContext> & { witness?: Witness } = {},
): ValidationContext {
  return {
    ledger,
    cursor: 400,
    witness: 'belt',
    pins: new Set(),
    supportedState: false,
    ...over,
  };
}

const response = (text: string, ids: string[], unsupported = false): string =>
  JSON.stringify({ claims: [{ text, evidence_ids: ids }], unsupported });

function checks(r: ReturnType<typeof validateResponse>): number[] {
  return r.ok ? [] : r.failures.map((f) => f.check);
}

describe('validateResponse', () => {
  it('accepts a cited, observational, correct claim', () => {
    const r = validateResponse(
      response('At 01:56:10 I read 1197 rpm.', ['EV-SPD-015610']),
      ctx(),
    );
    expect(r.ok).toBe(true);
  });

  it('check 3: another witness fails until it is pinned', () => {
    const raw = response('The drive read 38.8 A.', ['EV-CUR-015621']);
    expect(checks(validateResponse(raw, ctx()))).toContain(3);
    expect(
      validateResponse(raw, ctx({ pins: new Set(['EV-CUR-015621']) })).ok,
    ).toBe(true);
  });

  it('check 4: wrong value, wrong precision', () => {
    expect(
      checks(
        validateResponse(
          response('I read 1200 rpm.', ['EV-SPD-015610']),
          ctx(),
        ),
      ),
    ).toEqual([4]);
    expect(
      checks(
        validateResponse(
          response('I read 38.80 A.', ['EV-CUR-015621']),
          ctx({ witness: 'drive' }),
        ),
      ),
    ).toEqual([4]);
  });

  it('check 4: accepts a time difference and a note number', () => {
    expect(
      validateResponse(
        response('1 seconds apart: 1197 rpm then 1101 rpm.', [
          'EV-SPD-015610',
          'EV-SPD-015611',
        ]),
        ctx(),
      ).ok,
    ).toBe(true);
    expect(
      validateResponse(
        response('Note 2 says "rattle near line 3 guide rail."', ['EV-NOTE-2']),
        ctx({ witness: 'night-watch' }),
      ).ok,
    ).toBe(true);
  });

  it('check 5: causal sentence rejected before and accepted after a supported verdict', () => {
    const raw = response('I slowed because something held me.', [
      'EV-SPD-015611',
    ]);
    expect(checks(validateResponse(raw, ctx()))).toEqual([5]);
    expect(validateResponse(raw, ctx({ supportedState: true })).ok).toBe(true);
  });

  it.each([
    'It jammed there.',
    'It was seizing up.',
    'It burnt out.',
    'Therefore I slowed.',
    'As a result I slowed.',
    'Responsible for the drop.',
  ])('check 5 rejects %s before a supported verdict', (text) => {
    expect(
      checks(validateResponse(response(text, ['EV-SPD-015611']), ctx())),
    ).toContain(5);
  });

  it('check 6: invalid JSON and extra keys', () => {
    expect(checks(validateResponse('not json', ctx()))).toEqual([6]);
    expect(
      checks(
        validateResponse(
          JSON.stringify({ claims: [], unsupported: false, extra: 1 }),
          ctx(),
        ),
      ),
    ).toEqual([6]);
  });

  it('check 1: uncited claim; check 2: unknown and future IDs', () => {
    expect(
      checks(validateResponse(response('I saw nothing.', []), ctx())),
    ).toEqual([1]);
    expect(
      checks(
        validateResponse(response('I read it.', ['EV-SPD-999999']), ctx()),
      ),
    ).toContain(2);
    expect(
      checks(
        validateResponse(
          response('I read it.', ['EV-SPD-015611']),
          ctx({ cursor: 370 }),
        ),
      ),
    ).toContain(2);
  });

  it('a future ID written only in text fails check 2', () => {
    const r = validateResponse(
      response('Later, EV-SPD-015611 shows more.', ['EV-SPD-015610']),
      ctx({ cursor: 370 }),
    );
    expect(checks(r)).toContain(2);
  });
});
