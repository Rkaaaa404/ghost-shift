import type { NarrationSource } from '../../src/ghost/engine';
import type { ValidationCheck } from '../../src/ghost/engine';

/** Names of the environment variables that `config-invalid` may mention. */
export type ConfigVarName =
  | 'GEMINI_MODEL'
  | 'NARRATE_DAILY_CAP'
  | 'NARRATE_CLIENT_MAX'
  | 'NARRATE_CLIENT_WINDOW_S'
  | 'NARRATE_ATTEMPT_TIMEOUT_MS';

export type NarrateOutcome =
  | 'cache'
  | 'live'
  | 'live-rejected'
  | 'live-error'
  | 'live-timeout'
  | 'limit'
  | 'live-off'
  | 'no-provider'
  | 'template'
  | 'silent'
  | 'bad-request';

/**
 * The only shapes that can be logged. None can express a key, prompt,
 * question, raw output, token, error message, or client address.
 */
export type LogRecord =
  | {
      evt: 'narrate';
      status: 200 | 400 | 405 | 413;
      source?: NarrationSource | 'silent';
      outcome: NarrateOutcome;
      attempts: 0 | 1 | 2;
      failedChecks: readonly ValidationCheck[];
      latencyMs: number;
    }
  | { evt: 'config-invalid'; name: ConfigVarName }
  | { evt: 'provider-unconfigured' };

export type LogSink = (line: string) => void;

/** Writes one JSON line. */
export function logLine(
  record: LogRecord,
  sink: LogSink = (line) => console.log(line),
): void {
  sink(JSON.stringify(record));
}
