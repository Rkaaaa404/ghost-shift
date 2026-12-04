import { describe, expect, it, vi } from 'vitest';
import { parseNarrateBody } from './request';

// A second registered case with a shorter window: the request check reads the
// registry, not a literal.
vi.mock('../../src/engine/case-registry', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../src/engine/case-registry')>();
  const one = actual.getEngineCase('case-1');
  const two = {
    ...one,
    caseId: 'case-2' as const,
    config: { ...one.config, caseId: 'case-2' as const, windowEndT: 600 },
  };
  return {
    ...actual,
    getEngineCase: (id: string) =>
      id === 'case-2' ? two : actual.getEngineCase(id as 'case-1'),
    isRegisteredCase: (v: unknown) =>
      v === 'case-2' || actual.isRegisteredCase(v),
  };
});

function post(body: unknown): Request {
  return new Request('http://localhost/api/narrate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const base = {
  witness: 'belt',
  pins: [],
  question: { intent: 'observe' },
};

describe('request validation with a second registered case', () => {
  it('accepts the new id and applies its own window', async () => {
    const at600 = await parseNarrateBody(
      post({ ...base, caseId: 'case-2', cursor: 600 }),
    );
    expect(at600.ok && at600.value.caseId).toBe('case-2');
    const at601 = await parseNarrateBody(
      post({ ...base, caseId: 'case-2', cursor: 601 }),
    );
    expect(at601.ok).toBe(false);
    const accused = await parseNarrateBody(
      post({
        ...base,
        caseId: 'case-2',
        cursor: 10,
        accusation: { hypothesis: 'H3-jam', pins: [], cursor: 601 },
      }),
    );
    expect(accused.ok).toBe(false);
  });

  it('keeps Case 1 at its own window', async () => {
    const r = await parseNarrateBody(
      post({ ...base, caseId: 'case-1', cursor: 900 }),
    );
    expect(r.ok).toBe(true);
  });

  it('still rejects a declared id that is not registered', async () => {
    const r = await parseNarrateBody(
      post({ ...base, caseId: 'case-3', cursor: 5 }),
    );
    expect(r.ok).toBe(false);
  });
});
