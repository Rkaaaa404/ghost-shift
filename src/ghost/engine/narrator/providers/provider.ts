import type { RenderedPrompt } from '../prompts';

export type { RenderedPrompt } from '../prompts';

export interface NarratorProvider {
  readonly id: 'gemini' | 'fake';
  readonly model: string;
  generate(prompt: RenderedPrompt, signal: AbortSignal): Promise<string>;
}

export type ProviderErrorCode =
  'config' | 'provider-error' | 'empty' | 'aborted';

/** Carries a code and a fixed message only; never provider or environment text. */
export class ProviderError extends Error {
  readonly code: ProviderErrorCode;

  constructor(code: ProviderErrorCode, message: string) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
  }
}
