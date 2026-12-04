import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { check, reveal } from '../../engine';
import type { CoronerReport } from '../../engine';
import { CASE_1_DEFAULT_SEED } from '../../data/cases/case-1/scenario';
import type { EvidenceLedger } from '../../sim';
import { copy } from '../copy';
import { BOUNDARY_CURSORS } from '../constants';
import { defaultLedger, truncated } from '../test-support/ledgers';
import { buildCoronerMarkdown } from './coroner-markdown';
import type { ExportMeta } from './coroner-markdown';

const ledger: EvidenceLedger = defaultLedger();
const PINS = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'];
const ID = /EV-[A-Z]+(?:-[A-Z0-9]+)+/g;

type Branch = { kind: 'supported' | 'reveal'; cursor: number };

/** Supported needs the pins, so its cursor starts at 380 (the torque warning). */
const branchArb: fc.Arbitrary<Branch> = fc.oneof(
  {
    weight: 1,
    arbitrary: fc
      .oneof(
        fc.integer({ min: 380, max: 900 }),
        fc.constantFrom(...BOUNDARY_CURSORS.filter((c) => c >= 380)),
      )
      .map((cursor): Branch => ({ kind: 'supported', cursor })),
  },
  {
    weight: 1,
    arbitrary: fc
      .oneof(
        fc.integer({ min: 0, max: 900 }),
        fc.constantFrom(...BOUNDARY_CURSORS),
      )
      .map((cursor): Branch => ({ kind: 'reveal', cursor })),
  },
);

/** Shortened cursors: some before every step, some inside the case. */
const cutArb = fc.oneof(
  { weight: 1, arbitrary: fc.integer({ min: -200000, max: -129001 }) },
  { weight: 1, arbitrary: fc.integer({ min: -129000, max: 900 }) },
);

function build(b: Branch): CoronerReport {
  if (b.kind === 'supported') {
    const r = check(ledger, {
      hypothesis: 'H3-jam',
      pins: PINS,
      cursor: b.cursor,
    });
    if (!r.ok || r.value.report === undefined) {
      throw new Error(`no supported report at ${b.cursor}`);
    }
    return r.value.report;
  }
  const prior = check(ledger, {
    hypothesis: 'H1-motor-thermal',
    pins: [],
    cursor: b.cursor,
  });
  if (!prior.ok) throw new Error(`no prior at ${b.cursor}`);
  const r = reveal(ledger, prior.value, b.cursor);
  if (!r.ok) throw new Error(`no reveal at ${b.cursor}`);
  return r.value;
}

const metaFor = (report: CoronerReport): ExportMeta => ({
  caseTitle: copy.coronerExport.caseTitle,
  caseId: 'case-1',
  seed: CASE_1_DEFAULT_SEED,
  generatedFrom: report.path,
});

const idsIn = (text: string): string[] => text.match(ID) ?? [];

describe('buildCoronerMarkdown properties (coroner-export 1.1)', () => {
  it('P5 every id resolves at or before the cursor, every step prints once in order, and bytes repeat', () => {
    const seen = { supported: 0, reveal: 0 };
    fc.assert(
      fc.property(branchArb, (b) => {
        const report = build(b);
        seen[report.path] += 1;
        const meta = metaFor(report);
        const out = buildCoronerMarkdown(report, ledger, meta);

        for (const id of idsIn(out)) {
          const entry = ledger.byId(id);
          expect(entry, id).toBeDefined();
          if (entry !== undefined) {
            expect(entry.t, id).toBeLessThanOrEqual(report.cursor);
          }
        }

        let previous = -1;
        for (const step of report.steps) {
          const heading = `## ${copy.coronerStep(step.n)}: ${step.label}`;
          const at = out.indexOf(heading);
          expect(at, heading).toBeGreaterThan(previous);
          expect(out.indexOf(heading, at + 1), heading).toBe(-1);
          previous = at;
        }

        expect(buildCoronerMarkdown(report, ledger, meta)).toBe(out);
        // A copy made from a cursor-limited ledger is the same text (no future knowledge).
        const cut = truncated(ledger, report.cursor);
        expect(buildCoronerMarkdown(report, cut, meta)).toBe(out);
      }),
      { numRuns: 100 },
    );
    expect(seen.supported).toBeGreaterThan(0);
    expect(seen.reveal).toBeGreaterThan(0);
  }, 60_000);

  it('P5 a report whose ids are later than a shortened cursor still prints every step and no later id', () => {
    const seen = { later: 0, mixed: 0 };
    fc.assert(
      fc.property(branchArb, cutArb, (b, cut) => {
        const report = build(b);
        const shortened: CoronerReport = { ...report, cursor: cut };
        const out = buildCoronerMarkdown(shortened, ledger, metaFor(report));

        for (const step of report.steps) {
          expect(out, `step ${step.n}`).toContain(
            `## ${copy.coronerStep(step.n)}: ${step.label}`,
          );
        }
        for (const id of idsIn(out)) {
          const entry = ledger.byId(id);
          expect(entry, id).toBeDefined();
          if (entry !== undefined) expect(entry.t, id).toBeLessThanOrEqual(cut);
        }

        const allLater = report.steps.every((s) =>
          s.evidenceIds.every((id) => (ledger.byId(id)?.t ?? Infinity) > cut),
        );
        if (allLater) seen.later += 1;
        else seen.mixed += 1;
      }),
      { numRuns: 100 },
    );
    expect(seen.later).toBeGreaterThan(0);
    expect(seen.mixed).toBeGreaterThan(0);
  }, 60_000);
});
