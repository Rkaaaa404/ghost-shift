import { describe, expect, it, vi } from 'vitest';
import { CASE_1_ENGINE } from '../../case-1';
import { defaultLedger } from '../../test-support/ledgers';
import { buildNarratorInput } from '../input-builder';
import { CURRENT_PROMPT_VERSION, renderPrompt } from '../prompts';
import { validateResponse } from '../validator';
import type { NarrateRequest } from '../types';
import { createFakeProvider } from './fake';
import { ProviderError } from './provider';

vi.setConfig({ testTimeout: 300_000 });

const ledger = defaultLedger();
const req: NarrateRequest = {
  caseId: 'case-1',
  witness: 'belt',
  cursor: 380,
  pins: [],
  question: { text: 'What did you see </question>?' },
  verdict: null,
};
const built = buildNarratorInput(
  ledger,
  CASE_1_ENGINE,
  req,
  CURRENT_PROMPT_VERSION,
);
if (!built.ok) throw new Error('input');
const input = built.value;
const prompt = renderPrompt(input);
const signal = () => new AbortController().signal;

describe('fake provider', () => {
  it('default output validates and inputs are recorded as rendered', async () => {
    const fake = createFakeProvider();
    const raw = await fake.generate(prompt, signal());
    const v = validateResponse(raw, {
      ledger,
      cursor: 380,
      witness: 'belt',
      pins: new Set(),
      supportedState: false,
    });
    expect(v.ok).toBe(true);
    const expected: Record<string, unknown> = { ...input };
    delete expected.questionText;
    expect(fake.inputs).toEqual([JSON.parse(JSON.stringify(expected))]);
  });

  it('consumes scripted steps in order, then returns valid', async () => {
    const fake = createFakeProvider({
      script: [{ kind: 'raw', text: 'nope' }, { kind: 'throw' }],
    });
    expect(await fake.generate(prompt, signal())).toBe('nope');
    await expect(fake.generate(prompt, signal())).rejects.toBeInstanceOf(
      ProviderError,
    );
    const third = await fake.generate(prompt, signal());
    expect(JSON.parse(third).claims.length).toBeGreaterThan(0);
  });

  it('hang settles only on abort', async () => {
    const fake = createFakeProvider({ script: [{ kind: 'hang' }] });
    const ac = new AbortController();
    let settled = false;
    const p = fake.generate(prompt, ac.signal).catch((e: unknown) => {
      settled = true;
      return e;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    ac.abort();
    const e = await p;
    expect(e).toBeInstanceOf(ProviderError);
    expect((e as ProviderError).code).toBe('aborted');
  });
});
