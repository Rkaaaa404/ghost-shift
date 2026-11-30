import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const file = fileURLToPath(new URL('./input-builder.ts', import.meta.url));
const source = ts.createSourceFile(
  file,
  readFileSync(file, 'utf8'),
  ts.ScriptTarget.ES2022,
  true,
);

interface Import {
  specifier: string;
  typeOnly: boolean;
}

const imports: Import[] = [];
for (const node of source.statements) {
  if (
    (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
    node.moduleSpecifier !== undefined &&
    ts.isStringLiteral(node.moduleSpecifier)
  ) {
    const typeOnly = ts.isImportDeclaration(node)
      ? node.importClause?.isTypeOnly === true
      : node.isTypeOnly;
    imports.push({ specifier: node.moduleSpecifier.text, typeOnly });
  }
}

const ALLOWED = new Set([
  '../../sim',
  '../case-config',
  '../checker/types',
  '../witnesses',
  '../format',
  './intents',
  './types',
  '../result',
]);

describe('input-builder import allow-list', () => {
  it('imports only allow-listed modules', () => {
    const outside = imports.filter((i) => !ALLOWED.has(i.specifier));
    expect(outside).toEqual([]);
  });

  it('imports src/sim as types only', () => {
    const sim = imports.filter((i) => i.specifier === '../../sim');
    expect(sim.length).toBeGreaterThan(0);
    expect(sim.every((i) => i.typeOnly)).toBe(true);
  });

  it('does not reach the checker beyond its types, the case data or scenario', () => {
    for (const { specifier } of imports) {
      expect(specifier).not.toMatch(/checker\/(?!types$)/);
      expect(specifier).not.toMatch(/case-1$/);
      expect(specifier).not.toMatch(/data\/cases/);
      expect(specifier).not.toMatch(/sim\/scenario/);
    }
  });
});
