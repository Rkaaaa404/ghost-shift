import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCase } from '../src/sim';
import { CASE_1_ENGINE } from '../src/engine/case-1';
import { ProviderError } from '../src/engine/narrator/providers/provider';
import { parseArgs } from './lib/args';
import { buildTestimonyCache, formatSummary } from './lib/cache-builder';
import { MISSING_KEY_MESSAGE, selectProvider } from './lib/select-provider';

const DEFAULT_OUT = fileURLToPath(
  new URL('../src/data/cases/case-1/testimony-cache.json', import.meta.url),
);

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2), [
    'provider',
    'max-calls',
    'out',
    'concurrency',
  ]);
  if (!args.ok) {
    console.error(args.error);
    return 1;
  }
  const { provider: choice = 'live' } = args.value;

  let provider;
  try {
    provider = selectProvider(choice, process.env);
  } catch (e) {
    if (e instanceof ProviderError && e.code === 'config') {
      console.error(MISSING_KEY_MESSAGE);
      return 2;
    }
    throw e;
  }

  const ledger = runCase('case-1', CASE_1_ENGINE.defaultSeed).ledger;
  const summary = await buildTestimonyCache({
    provider,
    ledger,
    config: CASE_1_ENGINE,
    outPath: resolve(args.value.out ?? DEFAULT_OUT),
    ...(args.value.maxCalls === undefined
      ? {}
      : { maxCalls: args.value.maxCalls }),
    ...(args.value.concurrency === undefined
      ? {}
      : { concurrency: args.value.concurrency }),
    log: (line) => console.log(line),
  });
  console.log(formatSummary(summary));
  return summary.status === 'ok' ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  () => {
    // Fixed message: the original error could carry request details.
    console.error('cache:testimony failed.');
    process.exit(1);
  },
);
