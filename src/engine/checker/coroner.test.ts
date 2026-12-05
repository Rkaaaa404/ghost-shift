import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { defaultLedger } from '../test-support/ledgers';
import { check, reveal } from './check';
import type { CheckerResult, CoronerReport } from './types';

vi.setConfig({ testTimeout: 300_000 });

const ledger = defaultLedger();

function checked(
  hypothesis: string,
  pins: string[],
  cursor: number,
): CheckerResult {
  const r = check(ledger, { hypothesis, pins, cursor });
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
}

function revealed(prior: CheckerResult, cursor: number): CoronerReport {
  const r = reveal(ledger, prior, cursor);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
}

const stepIds = (report: CoronerReport): Record<number, readonly string[]> =>
  Object.fromEntries(report.steps.map((s) => [s.n, s.evidenceIds]));

describe('coroner report (default seed)', () => {
  const prior = checked('H1-motor-thermal', [], 900);

  it('Reveal at 900 lists all six steps with the case IDs', () => {
    const report = revealed(prior, 900);
    expect(report.path).toBe('reveal');
    expect(report.cursor).toBe(900);
    expect(report.steps.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(stepIds(report)).toEqual({
      1: ['EV-NOTE-2'],
      2: ['EV-SPD-015610'],
      3: ['EV-SPD-015611'],
      4: ['EV-ALM-1', 'EV-STS-015620-B1', 'EV-CUR-015621'],
      5: ['EV-TMP-015643'],
      6: expect.arrayContaining([
        'EV-STS-020005-B0',
        'EV-STS-020005-B2',
        'EV-STS-020005-B3',
        'EV-ALM-2',
        'EV-ALM-3',
      ]),
    });
    expect(stepIds(report)[6]).toHaveLength(5);
    expect(report.steps.every((s) => s.pinnedIds === undefined)).toBe(true);
    expect(report.steps.every((s) => s.label.length > 0)).toBe(true);
  });

  it('Reveal at 380 has steps 1-4 only and no current sample', () => {
    const report = revealed(prior, 380);
    expect(report.steps.map((s) => s.n)).toEqual([1, 2, 3, 4]);
    expect(stepIds(report)[4]).toEqual(['EV-ALM-1', 'EV-STS-015620-B1']);
    expect(report.steps.flatMap((s) => s.evidenceIds)).not.toContain(
      'EV-CUR-015621',
    );
  });

  it('Reveal works after any verdict, including insufficient', () => {
    const insufficient = checked('H3-jam', [], 380);
    expect(insufficient.verdict).toBe('insufficient');
    expect(revealed(insufficient, 380).path).toBe('reveal');
  });

  it('Reveal without a prior result returns NO_PRIOR_RESULT', () => {
    const r = reveal(ledger, null, 900);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('NO_PRIOR_RESULT');
  });

  it.each([-1, 901, 1.5, Number.NaN])('Reveal rejects cursor %s', (cursor) => {
    const r = reveal(ledger, prior, cursor);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('BAD_CURSOR');
  });

  it('a supported check lists the pinned IDs on steps 2-4', () => {
    const result = checked(
      'H3-jam',
      [
        'EV-SPD-015609',
        'EV-SPD-015610',
        'EV-SPD-015611',
        'EV-STS-015620-B1',
        'EV-CUR-015621',
      ],
      403,
    );
    expect(result.verdict).toBe('supported');
    const report = result.report as CoronerReport;
    expect(report.path).toBe('supported');
    expect(report.cursor).toBe(403);
    const pinned = Object.fromEntries(
      report.steps.map((s) => [s.n, s.pinnedIds]),
    );
    expect(pinned).toEqual({
      1: undefined,
      2: ['EV-SPD-015609', 'EV-SPD-015610'],
      3: ['EV-SPD-015611'],
      4: ['EV-STS-015620-B1', 'EV-CUR-015621'],
    });
  });

  it('contradicted and insufficient results carry no report', () => {
    expect(checked('H1-motor-thermal', [], 900).report).toBeUndefined();
    expect(checked('H2-bearing', [], 900).report).toBeUndefined();
    expect(checked('H3-jam', [], 900).report).toBeUndefined();
  });
});

describe('export scan', () => {
  const engineDir = fileURLToPath(new URL('..', import.meta.url));

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const path = join(dir, d.name);
      if (d.isDirectory()) return sourceFiles(path);
      return d.name.endsWith('.ts') && !d.name.endsWith('.test.ts')
        ? [path]
        : [];
    });
  }

  /** Exported functions whose declared return type mentions a report-bearing type. */
  function reportReturners(file: string): string[] {
    const sf = ts.createSourceFile(
      file,
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.ES2022,
      true,
    );
    const found: string[] = [];
    const mentions = (node: ts.TypeNode | undefined): boolean =>
      node !== undefined &&
      /CoronerReport|CheckerResult/.test(node.getText(sf));
    for (const st of sf.statements) {
      const exported = ts
        .getModifiers(st as ts.HasModifiers)
        ?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (!exported) continue;
      if (ts.isFunctionDeclaration(st) && st.name && mentions(st.type)) {
        found.push(st.name.text);
      } else if (ts.isVariableStatement(st)) {
        for (const d of st.declarationList.declarations) {
          const init = d.initializer;
          if (
            ts.isIdentifier(d.name) &&
            init &&
            (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) &&
            mentions(init.type)
          ) {
            found.push(d.name.text);
          }
        }
      }
    }
    return found;
  }

  it('only check.ts exports functions returning a report, and only check and reveal', () => {
    const files = sourceFiles(engineDir);
    expect(files.length).toBeGreaterThan(5);
    const byFile = files
      .map((f) => [f.slice(engineDir.length), reportReturners(f)] as const)
      .filter(([, names]) => names.length > 0);
    expect(byFile.map(([f]) => f.replace(/\\/g, '/'))).toEqual([
      'checker/check.ts',
    ]);
    // Overloads of one function are listed once each (the transitional ones too).
    expect([...new Set(byFile[0]?.[1] ?? [])].sort()).toEqual([
      'check',
      'reveal',
    ]);
  });
});

describe('coroner flavor hook', () => {
  const prior = checked('H1-motor-thermal', [], 900);
  const baseline = revealed(prior, 900);
  const flavorFor = (text: string, ids: string[]) => ({
    'belt-slows': { text, evidence_ids: ids },
  });
  const withFlavor = (
    flavor: Parameters<typeof reveal>[3] extends infer O
      ? O extends { flavor?: infer F }
        ? F
        : never
      : never,
  ): CoronerReport => {
    const r = reveal(ledger, prior, 900, { flavor });
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    return r.value;
  };
  const stripFlavor = (report: CoronerReport): CoronerReport => ({
    ...report,
    steps: report.steps.map((s) => {
      const copy = { ...s };
      delete copy.flavor;
      return copy;
    }),
  });

  it('attaches a valid flavor sentence', () => {
    const report = withFlavor(
      flavorFor('At 01:56:11 I read 1101 rpm.', ['EV-SPD-015611']),
    );
    const step = report.steps.find((s) => s.id === 'belt-slows');
    expect(step?.flavor?.evidence_ids).toEqual(['EV-SPD-015611']);
    expect(stripFlavor(report)).toEqual(baseline);
  });

  it.each([
    [
      'an ID outside the step',
      'At 01:56:10 I read 1197 rpm.',
      ['EV-SPD-015610'],
    ],
    [
      'a causal sentence on the reveal path',
      'The belt slowed because of it.',
      ['EV-SPD-015611'],
    ],
    ['no citation', 'At 01:56:11 I read 1101 rpm.', []],
  ])('drops flavor with %s', (_name, text, ids) => {
    const report = withFlavor(flavorFor(text, ids));
    expect(report.steps.every((s) => s.flavor === undefined)).toBe(true);
    expect(report).toEqual(baseline);
  });

  it('accepts the causal sentence on the supported path', () => {
    const pins = ['EV-SPD-015610', 'EV-SPD-015611', 'EV-STS-015620-B1'];
    const r = check(
      ledger,
      { hypothesis: 'H3-jam', pins, cursor: 403 },
      {
        flavor: flavorFor('The belt slowed because of it.', ['EV-SPD-015611']),
      },
    );
    if (!r.ok) throw new Error('check failed');
    const step = r.value.report?.steps.find((s) => s.id === 'belt-slows');
    expect(step?.flavor?.text).toBe('The belt slowed because of it.');
  });
});
