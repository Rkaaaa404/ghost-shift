import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { NARRATOR_RESPONSE_JSON_SCHEMA } from '../../src/engine/narrator/schema';
import { ProviderError } from '../../src/engine/narrator/providers/provider';
import type { NarratorProvider } from '../../src/engine/narrator/providers/provider';
import type { AllowedModel } from './config';

/** Allow-list: the model name decides the thinking setting, so cost and behaviour are known. */
export const MODEL_THINKING: Readonly<Record<AllowedModel, ThinkingLevel>> = {
  'gemini-3.6-flash': ThinkingLevel.MINIMAL,
  'gemini-3.8-flash': ThinkingLevel.LOW,
  'gemini-3.5-flash-lite': ThinkingLevel.MINIMAL,
};

export interface GeminiProviderOptions {
  apiKey: string | undefined;
  model: string;
  /** SDK request timeout. It is sent as a server deadline, which the API rejects under 10 s; the narrate server omits it and lets narrate() abort each attempt. */
  timeoutMs?: number;
  fetch?: typeof fetch;
}

function thinkingFor(model: string): ThinkingLevel | undefined {
  return Object.prototype.hasOwnProperty.call(MODEL_THINKING, model)
    ? MODEL_THINKING[model as AllowedModel]
    : undefined;
}

/**
 * Throws `ProviderError('config')` before any network use when the key is
 * unset or the model is not on the allow-list. SDK errors are replaced by
 * fixed messages: the originals can carry request URLs or bodies.
 */
export function createGeminiProvider(
  opts: GeminiProviderOptions,
): NarratorProvider {
  if (!opts.apiKey) {
    throw new ProviderError('config', 'Live narration is not configured.');
  }
  const thinkingLevel = thinkingFor(opts.model);
  if (thinkingLevel === undefined) {
    throw new ProviderError('config', 'Unsupported model.');
  }
  const ai = new GoogleGenAI({
    apiKey: opts.apiKey,
    httpOptions: {
      ...(opts.timeoutMs === undefined ? {} : { timeout: opts.timeoutMs }),
      retryOptions: { attempts: 1 },
      ...(opts.fetch === undefined ? {} : { fetch: opts.fetch }),
    },
  });
  return {
    id: 'gemini',
    model: opts.model,
    async generate(prompt, signal) {
      try {
        const res = await ai.models.generateContent({
          model: opts.model,
          contents: prompt.user,
          config: {
            systemInstruction: prompt.system,
            responseMimeType: 'application/json',
            responseJsonSchema: NARRATOR_RESPONSE_JSON_SCHEMA,
            temperature: 0.2,
            maxOutputTokens: 512,
            thinkingConfig: { thinkingLevel },
            candidateCount: 1,
            automaticContinuation: false,
            abortSignal: signal,
          },
        });
        const text = res.text;
        if (!text) throw new ProviderError('empty', 'Empty response.');
        return text;
      } catch (e) {
        if (e instanceof ProviderError) throw e;
        throw new ProviderError(
          signal.aborted ? 'aborted' : 'provider-error',
          'Provider call failed.',
        );
      }
    },
  };
}
