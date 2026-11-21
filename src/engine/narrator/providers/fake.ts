import { CAUSE_SEEKING } from '../intents';
import type { Claim, NarratorResponse } from '../schema';
import type { NarratorInput } from '../types';
import { ProviderError } from './provider';
import type { NarratorProvider, RenderedPrompt } from './provider';

export type FakeStep =
  | { kind: 'valid' }
  | { kind: 'raw'; text: string }
  | { kind: 'throw' }
  | { kind: 'hang' };

/** The input as the model sees it: `questionText` lives in the `<question>` block. */
export type RecordedInput = Omit<NarratorInput, 'questionText'>;

export interface FakeProvider extends NarratorProvider {
  readonly id: 'fake';
  /** Inputs parsed from each rendered `<case_data>` block, in call order. */
  readonly inputs: RecordedInput[];
  /** Prompts as rendered, in call order. */
  readonly prompts: RenderedPrompt[];
}

const OPEN = '<case_data>\n';
const CLOSE = '\n</case_data>';

function parseInput(prompt: RenderedPrompt): RecordedInput {
  const start = prompt.user.indexOf(OPEN);
  const end = prompt.user.indexOf(CLOSE);
  if (start < 0 || end < start) {
    throw new ProviderError('provider-error', 'Prompt has no case data.');
  }
  return JSON.parse(
    prompt.user.slice(start + OPEN.length, end),
  ) as RecordedInput;
}

function defaultOutput(input: RecordedInput): NarratorResponse {
  const pool = input.evidence.length > 0 ? input.evidence : input.pinned;
  const claims: Claim[] = [...pool]
    .reverse()
    .slice(0, 2)
    .map((e) => ({
      text: `At ${e.time} I recorded: ${e.summary}.`,
      evidence_ids: [e.id],
    }));
  const supported = input.verdict?.verdict === 'supported';
  return {
    claims,
    unsupported:
      input.intent === 'other' ||
      (CAUSE_SEEKING.has(input.intent) && !supported),
  };
}

/**
 * Deterministic provider for tests and offline builds. Needs no key and no
 * network. Steps are consumed one per call, then every call is `valid`.
 */
export function createFakeProvider(
  opts: { script?: readonly FakeStep[] } = {},
): FakeProvider {
  const script = [...(opts.script ?? [])];
  const inputs: RecordedInput[] = [];
  const prompts: RenderedPrompt[] = [];
  return {
    id: 'fake',
    model: 'fake',
    inputs,
    prompts,
    generate(prompt, signal) {
      const input = parseInput(prompt);
      inputs.push(input);
      prompts.push(prompt);
      const step: FakeStep = script.shift() ?? { kind: 'valid' };
      switch (step.kind) {
        case 'valid':
          return Promise.resolve(JSON.stringify(defaultOutput(input)));
        case 'raw':
          return Promise.resolve(step.text);
        case 'throw':
          return Promise.reject(
            new ProviderError('provider-error', 'Fake provider failure.'),
          );
        case 'hang':
          return new Promise<string>((_resolve, reject) => {
            const abort = (): void =>
              reject(new ProviderError('aborted', 'Aborted.'));
            if (signal.aborted) abort();
            else signal.addEventListener('abort', abort, { once: true });
          });
      }
    },
  };
}
