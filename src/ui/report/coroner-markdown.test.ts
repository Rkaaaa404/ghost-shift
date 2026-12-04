import { describe, expect, it } from 'vitest';
import { WITNESS_NAMES, check, formatValue, reveal } from '../../engine';
import type { CoronerReport } from '../../engine';
import { CASE_1_DEFAULT_SEED } from '../../data/cases/case-1/scenario';
import { copy } from '../copy';
import { defaultLedger } from '../test-support/ledgers';
import { buildCoronerMarkdown } from './coroner-markdown';
import type { ExportMeta } from './coroner-markdown';

const ledger = defaultLedger();
const SCAN_MS = 100;
const PINS = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'];

function supportedReport(): CoronerReport {
  const r = check(ledger, { hypothesis: 'H3-jam', pins: PINS, cursor: 380 });
  if (!r.ok || r.value.report === undefined) throw new Error('no report');
  return r.value.report;
}

function revealReport(): CoronerReport {
  const prior = check(ledger, {
    hypothesis: 'H1-motor-thermal',
    pins: [],
    cursor: 900,
  });
  if (!prior.ok) throw new Error('no prior');
  const r = reveal(ledger, prior.value, 900);
  if (!r.ok) throw new Error('no reveal');
  return r.value;
}

const metaFor = (report: CoronerReport): ExportMeta => ({
  caseTitle: copy.coronerExport.caseTitle,
  caseId: 'case-1',
  seed: CASE_1_DEFAULT_SEED,
  generatedFrom: report.path,
});

function lineWith(out: string, id: string): string {
  const line = out.split('\n').find((l) => l.startsWith(`- ${id} `));
  if (line === undefined) throw new Error(`no line for ${id}`);
  return line;
}

describe('buildCoronerMarkdown (coroner-export 1.1)', () => {
  it('prints the title, simulated line, case, seed and path in order', () => {
    const out = buildCoronerMarkdown(
      supportedReport(),
      ledger,
      metaFor(supportedReport()),
    );
    const at = [
      `# ${copy.coronerExport.caseTitle}: ${copy.coronerExport.titleSuffix}`,
      copy.coronerExport.simulated,
      `Case: case-1 · Seed: ${CASE_1_DEFAULT_SEED}`,
      `Path: ${copy.coronerExport.path.supported}`,
    ].map((s) => {
      const i = out.indexOf(s);
      expect(i, s).toBeGreaterThanOrEqual(0);
      return i;
    });
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('shows the id, wall clock, witness and scaled register value of a sample', () => {
    const out = buildCoronerMarkdown(
      supportedReport(),
      ledger,
      metaFor(supportedReport()),
    );
    const line = lineWith(out, 'EV-SPD-015610');
    expect(line).toContain(`- EV-SPD-015610 · 01:56:10 · ${WITNESS_NAMES.belt} · `);
    const speed = ledger.byId('EV-SPD-015610');
    if (speed?.kind !== 'sample') throw new Error('not a sample');
    expect(line).toContain(
      `register 40003 = ${formatValue('SPD', speed.raw)} ${copy.unit.SPD}`,
    );

    const current = ledger.byId('EV-CUR-015621');
    if (current?.kind !== 'sample') throw new Error('not a sample');
    const revealed = revealReport();
    const shown = buildCoronerMarkdown(revealed, ledger, metaFor(revealed));
    expect(lineWith(shown, 'EV-CUR-015621')).toContain(
      `register 40001 = ${formatValue('CUR', current.raw)} ${copy.unit.CUR}`,
    );
  });

  it('adds the Modbus scan number to a status change and to an alarm', () => {
    const out = buildCoronerMarkdown(
      supportedReport(),
      ledger,
      metaFor(supportedReport()),
    );
    const status = ledger.byId('EV-STS-015620-B1');
    if (status?.kind !== 'status-change') throw new Error('not a status');
    expect(Number.isInteger(status.scanMs / SCAN_MS)).toBe(true);
    expect(lineWith(out, 'EV-STS-015620-B1')).toContain(
      ` · scan ${status.scanMs / SCAN_MS}`,
    );

    const alarm = ledger.byId('EV-ALM-1');
    if (alarm?.kind !== 'alarm') throw new Error('not an alarm');
    expect(lineWith(out, 'EV-ALM-1')).toContain(
      ` · scan ${alarm.scanMs / SCAN_MS}`,
    );
  });

  it('prints the ledger digest only when one is given', () => {
    const report = supportedReport();
    const plain = buildCoronerMarkdown(report, ledger, metaFor(report));
    expect(plain).not.toContain('Ledger digest:');
    const digest = '594a5055980f';
    const withDigest = buildCoronerMarkdown(report, ledger, {
      ...metaFor(report),
      ledgerDigest: digest,
    });
    expect(withDigest).toContain(`Ledger digest: ${digest}`);
  });

  it('ends a supported report with the pinned ids and has no pins section after a reveal', () => {
    const report = supportedReport();
    const out = buildCoronerMarkdown(report, ledger, metaFor(report));
    const tail = out.slice(out.indexOf(`## ${copy.coronerExport.pins}`));
    for (const id of PINS) expect(tail, id).toContain(id);
    expect(out.trimEnd().split('\n').at(-1)).toMatch(/^- Step \d: /);

    const revealed = revealReport();
    const shown = buildCoronerMarkdown(revealed, ledger, metaFor(revealed));
    expect(shown).not.toContain(`## ${copy.coronerExport.pins}`);
    expect(shown).toContain(`Path: ${copy.coronerExport.path.reveal}`);
    expect(shown).toContain(copy.coronerExport.revealed);
  });

  it('gives the same bytes on every call', () => {
    const report = supportedReport();
    const meta = metaFor(report);
    expect(buildCoronerMarkdown(report, ledger, meta)).toBe(
      buildCoronerMarkdown(report, ledger, meta),
    );
  });

  it('contains no calendar date', () => {
    const report = revealReport();
    const out = buildCoronerMarkdown(report, ledger, metaFor(report));
    expect(out).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it('prints a flavor sentence under its step', () => {
    const report = supportedReport();
    const step = report.steps[0];
    if (step === undefined) throw new Error('no step');
    const withFlavor: CoronerReport = {
      ...report,
      steps: report.steps.map((s) =>
        s.n === 1
          ? { ...s, flavor: { text: 'The belt kept its pace.', evidence_ids: [step.evidenceIds[0] ?? ''] } }
          : s,
      ),
    };
    const out = buildCoronerMarkdown(withFlavor, ledger, metaFor(report));
    const head = out.indexOf(`## ${copy.coronerStep(1)}: ${step.label}`);
    const next = out.indexOf(`## ${copy.coronerStep(2)}:`);
    const at = out.indexOf('The belt kept its pace.');
    expect(at).toBeGreaterThan(head);
    expect(at).toBeLessThan(next);
  });
});
