import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runCase } from '../src/sim';
import { CASE_1_ENGINE } from '../src/engine/case-1';
import { parseArgs } from './lib/args';
import { runGroundingEval } from './lib/grounding-eval';
import { selectProvider } from './lib/select-provider';

const FIXTURE = fileURLToPath(
  new URL('../src/data/cases/case-1/eval-questions.json', import.meta.url),
);
const REPORT_DIR = fileURLToPath(new URL('../.eval-reports/', import.meta.url));

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2), ['provider']);
  if (!args.ok) {
    console.error(args.error);
    return 1;
  }

  let fixtureJson: unknown;
  try {
    fixtureJson = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  } catch {
    console.error('Invalid eval fixture: cannot read or parse the file.');
    return 1;
  }

  const ledger = runCase('case-1', CASE_1_ENGINE.defaultSeed).ledger;
  const choice = args.value.provider ?? 'auto';
  const outcome = await runGroundingEval({
    fixtureJson,
    ledger,
    config: CASE_1_ENGINE,
    createProvider: () => selectProvider(choice, process.env),
  });

  if (outcome.report !== '') {
    console.log(outcome.report);
    mkdirSync(REPORT_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = `${REPORT_DIR}grounding-${stamp}.md`;
    writeFileSync(file, outcome.report, 'utf8');
    console.log(`Report written to .eval-reports/grounding-${stamp}.md`);
  }
  if (outcome.message !== undefined) console.error(outcome.message);
  for (const v of outcome.violations) {
    console.error(
      `Citation violation: ${v.question} ${v.where} check ${v.violation.check}` +
        (v.violation.id === undefined ? '' : ` ${v.violation.id}`),
    );
  }
  console.log(`Provider calls: ${outcome.callCount}`);
  return outcome.exitCode;
}

main().then(
  (code) => process.exit(code),
  () => {
    console.error('eval:grounding failed.');
    process.exit(1);
  },
);
