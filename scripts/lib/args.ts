import type { Result } from '../../src/engine/result';

export type ProviderChoice = 'live' | 'fake';
export type FlagName = 'provider' | 'max-calls' | 'out' | 'concurrency';

export interface ParsedArgs {
  provider?: ProviderChoice;
  maxCalls?: number;
  out?: string;
  concurrency?: number;
}

function positiveInt(value: string): number | undefined {
  return /^\d{1,6}$/.test(value) && Number(value) > 0
    ? Number(value)
    : undefined;
}

/**
 * Parses `--name=value` flags. Unknown flags, flags not in `allowed`, repeated
 * flags and malformed values are errors. The message never echoes a value.
 */
export function parseArgs(
  argv: readonly string[],
  allowed: readonly FlagName[],
): Result<ParsedArgs, string> {
  const out: ParsedArgs = {};
  const seen = new Set<string>();
  for (const arg of argv) {
    const match = /^--([a-z-]+)=(.*)$/.exec(arg);
    if (match === null) return { ok: false, error: 'Unknown argument.' };
    const name = match[1] as string;
    const value = match[2] as string;
    if (!(allowed as readonly string[]).includes(name)) {
      return { ok: false, error: `Unknown flag --${name}.` };
    }
    if (seen.has(name)) {
      return { ok: false, error: `Repeated flag --${name}.` };
    }
    seen.add(name);
    switch (name as FlagName) {
      case 'provider':
        if (value !== 'live' && value !== 'fake') {
          return { ok: false, error: '--provider must be live or fake.' };
        }
        out.provider = value;
        break;
      case 'max-calls': {
        const n = positiveInt(value);
        if (n === undefined) {
          return {
            ok: false,
            error: '--max-calls must be a positive integer.',
          };
        }
        out.maxCalls = n;
        break;
      }
      case 'concurrency': {
        const n = positiveInt(value);
        if (n === undefined) {
          return {
            ok: false,
            error: '--concurrency must be a positive integer.',
          };
        }
        out.concurrency = n;
        break;
      }
      case 'out':
        if (value === '') {
          return { ok: false, error: '--out must not be empty.' };
        }
        out.out = value;
        break;
    }
  }
  return { ok: true, value: out };
}
