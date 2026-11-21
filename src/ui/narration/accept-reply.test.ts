import { beforeAll, describe, expect, it } from 'vitest';
import { CASE_1_ENGINE, narrate } from '../../engine';
import type { NarrateRequest, Narration } from '../../engine';
import { caseDataFor } from '../test-support/arbitraries';
import { acceptLiveReply } from './accept-reply';

const data = caseDataFor();

const req: NarrateRequest = {
  caseId: 'case-1',
  witness: 'belt',
  cursor: 380,
  pins: [],
  question: { intent: 'observe' },
  verdict: null,
};

let local: Extract<Narration, { kind: 'testimony' }>;

/** A reply as the server's `toNarrationBody` writes it. */
function reply(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    kind: 'testimony',
    witness: local.witness,
    cursor: local.cursor,
    claims: local.claims.map((c) => ({
      text: c.text,
      evidence_ids: [...c.evidence_ids],
    })),
    unsupported: local.unsupported,
    source: 'live',
    ...overrides,
  };
}

beforeAll(async () => {
  const r = await narrate(req, {
    ledger: data.ledger,
    config: CASE_1_ENGINE,
    cache: data.cache,
  });
  if (!r.ok || r.value.kind !== 'testimony') throw new Error('setup');
  local = r.value;
});

describe('acceptLiveReply (11.4)', () => {
  it('accepts a valid testimony reply and returns the parsed copy', () => {
    const json = reply();
    const accepted = acceptLiveReply(json, req, data);
    expect(accepted).toEqual({ ...local, source: 'live' });
    // The shown claims are the validator's copy, not the reply's objects.
    if (accepted?.kind !== 'testimony') throw new Error('kind');
    expect(accepted.claims[0]).not.toBe((json.claims as unknown[])[0]);
  });

  it('accepts each source value', () => {
    for (const source of ['live', 'cache', 'template']) {
      expect(acceptLiveReply(reply({ source }), req, data)).not.toBeNull();
    }
  });

  it('rejects a non-object body', () => {
    for (const json of [null, 'text', 42, [reply()], undefined]) {
      expect(acceptLiveReply(json, req, data)).toBeNull();
    }
  });

  it('rejects a wrong kind', () => {
    expect(acceptLiveReply(reply({ kind: 'verdict' }), req, data)).toBeNull();
    expect(acceptLiveReply(reply({ kind: undefined }), req, data)).toBeNull();
  });

  it('rejects a witness or cursor mismatch', () => {
    expect(acceptLiveReply(reply({ witness: 'drive' }), req, data)).toBeNull();
    expect(acceptLiveReply(reply({ cursor: 381 }), req, data)).toBeNull();
    expect(acceptLiveReply(reply({ cursor: '380' }), req, data)).toBeNull();
  });

  it('rejects a bad source', () => {
    for (const source of ['séance', 'LIVE', undefined, 1]) {
      expect(acceptLiveReply(reply({ source }), req, data)).toBeNull();
    }
  });

  it('rejects a reply that fails validation', () => {
    // Check 2: a future evidence ID.
    expect(
      acceptLiveReply(
        reply({
          claims: [{ text: 'I slowed.', evidence_ids: ['EV-SPD-015700'] }],
        }),
        req,
        data,
      ),
    ).toBeNull();
    // Check 1: an uncited claim.
    expect(
      acceptLiveReply(
        reply({ claims: [{ text: 'I was fine.', evidence_ids: [] }] }),
        req,
        data,
      ),
    ).toBeNull();
    // Check 3: another witness's evidence that is not pinned.
    expect(
      acceptLiveReply(
        reply({
          claims: [
            { text: 'The drive spoke.', evidence_ids: ['EV-CUR-015620'] },
          ],
        }),
        req,
        data,
      ),
    ).toBeNull();
    // Check 5: a causal term without a supported verdict.
    expect(
      acceptLiveReply(
        reply({
          claims: [
            {
              text: 'The jam caused the stop.',
              evidence_ids: ['EV-SPD-015620'],
            },
          ],
        }),
        req,
        data,
      ),
    ).toBeNull();
    // Check 6: extra keys.
    expect(acceptLiveReply(reply({ unsupported: 'no' }), req, data)).toBeNull();
  });

  it('accepts another witness evidence once it is pinned', () => {
    const claims = [
      { text: 'The drive spoke.', evidence_ids: ['EV-CUR-015620'] },
    ];
    expect(
      acceptLiveReply(
        reply({ claims }),
        { ...req, pins: ['EV-CUR-015620'] },
        data,
      ),
    ).not.toBeNull();
  });

  it('accepts silent only for a witness with no visible entry', () => {
    const silent = { kind: 'silent', witness: 'night-watch', cursor: 300 };
    expect(
      acceptLiveReply(
        silent,
        { ...req, witness: 'night-watch', cursor: 300 },
        data,
      ),
    ).toEqual(silent);
    expect(
      acceptLiveReply(
        { ...silent, cursor: 340 },
        { ...req, witness: 'night-watch', cursor: 340 },
        data,
      ),
    ).toBeNull();
    expect(
      acceptLiveReply(
        { kind: 'silent', witness: 'belt', cursor: 380 },
        req,
        data,
      ),
    ).toBeNull();
  });
});
