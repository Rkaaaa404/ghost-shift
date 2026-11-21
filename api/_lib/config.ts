import { logLine } from './log';
import type { ConfigVarName, LogRecord } from './log';

/** Models the provider knows a thinking setting for. */
export const ALLOWED_MODELS = [
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
] as const;
export type AllowedModel = (typeof ALLOWED_MODELS)[number];

export const DEFAULT_MODEL: AllowedModel = 'gemini-3.6-flash';
export const MIN_ATTEMPT_TIMEOUT_MS = 1000;
export const MAX_ATTEMPT_TIMEOUT_MS = 8000;

/** No secret fields: the key is read from the environment by the handler only. */
export interface ServerConfig {
  /** True only when `NARRATE_LIVE` is exactly `on`. */
  live: boolean;
  hasKey: boolean;
  model: AllowedModel;
  dailyCap: number;
  clientMax: number;
  clientWindowS: number;
  attemptTimeoutMs: number;
}

export type Env = Readonly<Record<string, string | undefined>>;

function isAllowedModel(value: string): value is AllowedModel {
  return (ALLOWED_MODELS as readonly string[]).includes(value);
}

/**
 * Reads the design's variables. Unset or empty values use the default; an
 * invalid value uses the default and logs the variable name only.
 */
export function readServerConfig(
  env: Env,
  log: (record: LogRecord) => void = (record) => logLine(record),
): ServerConfig {
  const invalid = (name: ConfigVarName): void =>
    log({ evt: 'config-invalid', name });

  const int = (
    name: ConfigVarName,
    fallback: number,
    min: number,
  ): number => {
    const raw = env[name]?.trim();
    if (raw === undefined || raw === '') return fallback;
    const value = /^\d{1,9}$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isInteger(value) || value < min) {
      invalid(name);
      return fallback;
    }
    return value;
  };

  let model: AllowedModel = DEFAULT_MODEL;
  const rawModel = env.GEMINI_MODEL?.trim();
  if (rawModel !== undefined && rawModel !== '') {
    if (isAllowedModel(rawModel)) model = rawModel;
    else invalid('GEMINI_MODEL');
  }

  const dailyCap = int('NARRATE_DAILY_CAP', 8, 0);
  const clientMax = int('NARRATE_CLIENT_MAX', 4, 0);
  const clientWindowS = int('NARRATE_CLIENT_WINDOW_S', 3600, 1);
  const timeout = int('NARRATE_ATTEMPT_TIMEOUT_MS', 4000, 0);
  return {
    live: env.NARRATE_LIVE === 'on',
    hasKey: (env.GEMINI_API_KEY ?? '') !== '',
    model,
    dailyCap,
    clientMax,
    clientWindowS,
    attemptTimeoutMs: Math.min(
      MAX_ATTEMPT_TIMEOUT_MS,
      Math.max(MIN_ATTEMPT_TIMEOUT_MS, timeout),
    ),
  };
}
