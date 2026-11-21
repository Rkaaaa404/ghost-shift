import { createFakeProvider } from '../../src/engine/narrator/providers/fake';
import { ProviderError } from '../../src/engine/narrator/providers/provider';
import type { NarratorProvider } from '../../src/engine/narrator/providers/provider';
import { createGeminiProvider } from '../../api/_lib/gemini-provider';
import { readServerConfig } from '../../api/_lib/config';
import type { Env } from '../../api/_lib/config';
import type { ProviderChoice } from './args';

/** Per-call timeout for offline runs; longer than the interactive server limit. */
export const SCRIPT_TIMEOUT_MS = 20_000;

export const MISSING_KEY_MESSAGE = 'GEMINI_API_KEY is not set.';

/**
 * `fake` never reads the environment. `live` needs `GEMINI_API_KEY` and throws
 * `ProviderError('config')` without it. `auto` (the eval default) is live only
 * when a key is set. `env` is injected so tests never depend on the real one.
 */
export function selectProvider(
  choice: ProviderChoice | 'auto',
  env: Env,
): NarratorProvider {
  if (choice === 'fake') return createFakeProvider();
  const hasKey = (env.GEMINI_API_KEY ?? '') !== '';
  if (choice === 'auto' && !hasKey) return createFakeProvider();
  if (!hasKey) throw new ProviderError('config', MISSING_KEY_MESSAGE);
  const config = readServerConfig(env, () => undefined);
  return createGeminiProvider({
    apiKey: env.GEMINI_API_KEY,
    model: config.model,
    timeoutMs: SCRIPT_TIMEOUT_MS,
  });
}
