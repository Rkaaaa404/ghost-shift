import { WITNESS_NAMES, formatValue, wallClock } from '../../engine';
import type { CoronerReport, CoronerStep } from '../../engine';
import type {
  EvidenceEntry,
  EvidenceId,
  EvidenceLedger,
  RegisterAddress,
  SignalCode,
} from '../../sim';
import { copy } from '../copy';

/**
 * One PLC scan in milliseconds (register-map.md, Timing). Stated here because
 * the sim barrel does not export `SCAN_MS` and lint forbids deep `sim/` imports.
 */
const SCAN_MS = 100;

export interface ExportMeta {
  caseTitle: string;
  caseId: string;
  seed: number;
  ledgerDigest?: string;
  generatedFrom: 'supported' | 'reveal';
}

/** The entry for an id, only when the report may show it: known, and not after the cursor. */
function visibleEntry(
  ledger: EvidenceLedger,
  report: CoronerReport,
  id: EvidenceId,
): EvidenceEntry | undefined {
  const entry = ledger.byId(id);
  return entry !== undefined && entry.t <= report.cursor ? entry : undefined;
}

/** "register 40003 = 1197 rpm": the address and the scaled value, with the unit where one applies. */
function registerText(
  code: SignalCode,
  register: RegisterAddress,
  raw: number,
): string {
  const unit = code === 'STS' ? '' : copy.unit[code];
  const value = formatValue(code, raw);
  const shown = unit === '' ? value : `${value} ${unit}`;
  return `${copy.coronerExport.register} ${register} = ${shown}`;
}

/** One bullet for an evidence entry: id, wall clock, witness, summary, then register and scan when present. */
function entryLine(entry: EvidenceEntry): string {
  const parts: string[] = [
    `- ${entry.id}`,
    wallClock(entry.t),
    WITNESS_NAMES[entry.witness],
    entry.summary,
  ];
  if (entry.kind === 'sample' || entry.kind === 'trend') {
    parts.push(registerText(entry.code, entry.register, entry.raw));
  } else if (entry.kind === 'status-change') {
    parts.push(registerText('STS', entry.register, entry.raw));
  }
  if (entry.kind === 'status-change' || entry.kind === 'alarm') {
    parts.push(`${copy.coronerExport.scan} ${entry.scanMs / SCAN_MS}`);
  }
  return parts.join(' · ');
}

function stepBlock(
  ledger: EvidenceLedger,
  report: CoronerReport,
  step: CoronerStep,
): string[] {
  const lines: string[] = [
    `## ${copy.coronerStep(step.n)}: ${step.label}`,
    '',
  ];
  for (const id of step.evidenceIds) {
    const entry = visibleEntry(ledger, report, id);
    if (entry !== undefined) lines.push(entryLine(entry));
  }
  if (step.flavor !== undefined) {
    lines.push('', step.flavor.text);
  }
  return lines;
}

function pinsBlock(
  ledger: EvidenceLedger,
  report: CoronerReport,
): string[] {
  const lines: string[] = ['', `## ${copy.coronerExport.pins}`, ''];
  for (const step of report.steps) {
    const ids = (step.pinnedIds ?? [])
      .filter((id) => visibleEntry(ledger, report, id) !== undefined);
    if (ids.length > 0) {
      lines.push(`- ${copy.coronerStep(step.n)}: ${ids.join(', ')}`);
    }
  }
  return lines;
}

/**
 * The Markdown copy of a coroner's report (coroner-export 1 to 6). Pure: the
 * same inputs give the same string, with no date and no clock. Every id is
 * resolved through the ledger and kept only when its entry exists and is not
 * after `report.cursor`, so the copy cannot show what the player could not see.
 */
export function buildCoronerMarkdown(
  report: CoronerReport,
  ledger: EvidenceLedger,
  meta: ExportMeta,
): string {
  const header: string[] = [
    `# ${meta.caseTitle}: ${copy.coronerExport.titleSuffix}`,
    '',
    copy.coronerExport.simulated,
    copy.coronerExport.caseLine(meta.caseId, meta.seed),
  ];
  if (meta.ledgerDigest !== undefined) {
    header.push(copy.coronerExport.digestLine(meta.ledgerDigest));
  }
  header.push(
    copy.coronerExport.pathLine(copy.coronerExport.path[meta.generatedFrom]),
  );
  if (report.path === 'reveal') {
    header.push('', copy.coronerExport.revealed);
  }

  const body: string[] = [];
  for (const step of report.steps) {
    body.push('', ...stepBlock(ledger, report, step));
  }
  const pins = report.path === 'supported' ? pinsBlock(ledger, report) : [];

  return `${[...header, ...body, ...pins].join('\n')}\n`;
}
