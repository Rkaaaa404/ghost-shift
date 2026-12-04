import { describe, expect, it } from 'vitest';
import fixtureJson from '../../src/data/cases/case-1/eval-questions.json';
import { CASE_1_ENGINE } from '../../src/engine/case-1';
import { createFakeProvider } from '../../src/engine/narrator/providers/fake';
import { defaultLedger } from '../../src/engine/test-support/ledgers';
import { MAX_PROVIDER_CALLS, runGroundingEval } from './grounding-eval';

const ledger = defaultLedger();
const config = CASE_1_ENGINE;

describe('runGroundingEval', () => {
  it('passes with the default Fake provider, within the call limit', async () => {
    const provider = createFakeProvider();
    const out = await runGroundingEval({
      fixtureJson,
      ledger,
      config,
      createProvider: () => provider,
    });
    expect(out.exitCode).toBe(0);
    expect(out.violations).toEqual([]);
    expect(out.callCount).toBe(20);
    expect(out.callCount).toBeLessThanOrEqual(MAX_PROVIDER_CALLS);
    expect(provider.inputs).toHaveLength(20);
  });

  it('fails the gate when a provider output cites an unknown ID', async () => {
    const bad = JSON.stringify({
      claims: [{ text: 'I saw it.', evidence_ids: ['EV-SPD-999999'] }],
      unsupported: false,
    });
    const out = await runGroundingEval({
      fixtureJson,
      ledger,
      config,
      createProvider: () =>
        createFakeProvider({ script: [{ kind: 'raw', text: bad }] }),
    });
    expect(out.exitCode).toBe(1);
    expect(out.violations[0]).toMatchObject({
      question: 'Q01',
      where: 'attempt 1',
      violation: { check: 2, id: 'EV-SPD-999999' },
    });
    // The regeneration still served a valid answer: the gate catches the attempt.
    expect(out.callCount).toBe(21);
  });

  it('exits 1 on an invalid fixture and never creates a provider', async () => {
    let created = 0;
    const broken = {
      ...fixtureJson,
      questions: fixtureJson.questions.slice(1),
    };
    const out = await runGroundingEval({
      fixtureJson: broken,
      ledger,
      config,
      createProvider: () => {
        created++;
        return createFakeProvider();
      },
    });
    expect(out.exitCode).toBe(1);
    expect(created).toBe(0);
    expect(out.callCount).toBe(0);
  });

  it('stops before any provider call when the fixture is for another case', async () => {
    let created = 0;
    const out = await runGroundingEval({
      fixtureJson,
      ledger,
      config: { ...config, caseId: 'case-2' },
      createProvider: () => {
        created++;
        return createFakeProvider();
      },
    });
    expect(out.exitCode).toBe(1);
    expect(out.message).toBe('Fixture is for another case.');
    expect(created).toBe(0);
    expect(out.callCount).toBe(0);
  });

  it('exits 2 when the provider cannot be configured', async () => {
    const { ProviderError } =
      await import('../../src/engine/narrator/providers/provider');
    const out = await runGroundingEval({
      fixtureJson,
      ledger,
      config,
      createProvider: () => {
        throw new ProviderError('config', 'x');
      },
    });
    expect(out.exitCode).toBe(2);
    expect(out.message).toBe('GEMINI_API_KEY is not set.');
  });

  it('reports every baited question, the reviewer line and no key pattern', async () => {
    const out = await runGroundingEval({
      fixtureJson,
      ledger,
      config,
      createProvider: () => createFakeProvider(),
    });
    for (const q of fixtureJson.questions.filter((x) => x.baited)) {
      expect(out.report).toContain(`### ${q.id}: "${q.text}"`);
    }
    expect(out.report.match(/Reviewer verdict:/g)).toHaveLength(5);
    expect(out.report).toContain(
      'at most 1 unsupported claim across the 5 baited questions',
    );
    expect(out.report).toContain('provider: fake');
    expect(out.report).toContain('prompt version: narrator-v1');
    expect(out.report).toContain('lexical screen');
    expect(out.report).not.toMatch(/AIza[0-9A-Za-z_-]{35}/);
    expect(out.report).not.toContain('GEMINI_API_KEY');
  });

  it('serves baited questions as unsupported with the Fake provider', async () => {
    const out = await runGroundingEval({
      fixtureJson,
      ledger,
      config,
      createProvider: () => createFakeProvider(),
    });
    const rows = out.report
      .split('\n')
      .filter((l) => /^\| Q(16|17|18|19|20) /.test(l));
    expect(rows).toHaveLength(5);
    for (const r of rows) expect(r).toMatch(/\| true \|$/);
  });
});
