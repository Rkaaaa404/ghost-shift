import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * Every player-facing string comes from `copy.ts` (19.1, 19.2, D21). In the
 * three room folders a `.tsx` file may not contain JSX text with a letter or
 * digit, nor a literal string for a text-carrying attribute.
 */

const FOLDERS = ['room', 'notebook', 'onboarding'] as const;
const TEXT_ATTRIBUTES = new Set([
  'aria-label',
  'title',
  'alt',
  'placeholder',
  'label',
]);

const uiRoot = fileURLToPath(new URL('.', import.meta.url));

interface Violation {
  line: number;
  what: string;
}

function isStringish(expression: ts.Expression): boolean {
  return (
    ts.isStringLiteral(expression) ||
    ts.isNoSubstitutionTemplateLiteral(expression) ||
    ts.isTemplateExpression(expression)
  );
}

/** Violations of 19.1 and 19.2 in one source text. */
function findViolations(
  source: string,
  fileName = 'in-memory.tsx',
): Violation[] {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const out: Violation[] = [];
  const lineOf = (node: ts.Node): number =>
    file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node) && /[\p{L}\p{N}]/u.test(node.text)) {
      out.push({ line: lineOf(node), what: `JSX text "${node.text.trim()}"` });
    }
    if (
      ts.isJsxAttribute(node) &&
      TEXT_ATTRIBUTES.has(node.name.getText(file))
    ) {
      const init = node.initializer;
      const literal =
        init !== undefined &&
        (ts.isStringLiteral(init) ||
          (ts.isJsxExpression(init) &&
            init.expression !== undefined &&
            isStringish(init.expression)));
      if (literal) {
        out.push({
          line: lineOf(node),
          what: `literal ${node.name.getText(file)}`,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}

/** Every non-test `.tsx` file under a folder, or [] when it does not exist. */
function sourceFiles(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const name of names) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (name.endsWith('.tsx') && !/\.test\.tsx$/.test(name)) {
      out.push(path);
    }
  }
  return out;
}

describe('copy rules (19.1, 19.2)', () => {
  it('reports JSX text', () => {
    expect(findViolations('const a = <p>Hello</p>;')).toHaveLength(1);
    expect(findViolations('const a = <p>42</p>;')).toHaveLength(1);
  });

  it('reports a literal aria-label', () => {
    const found = findViolations('const a = <button aria-label="Close" />;');
    expect(found).toHaveLength(1);
    expect(found[0]?.what).toBe('literal aria-label');
  });

  it('reports a literal title, also inside an expression', () => {
    expect(findViolations('const a = <p title="Hint" />;')).toHaveLength(1);
    expect(findViolations("const a = <p title={'Hint'} />;")).toHaveLength(1);
  });

  it('reports a literal alt, placeholder and label', () => {
    for (const attribute of ['alt', 'placeholder', 'label']) {
      expect(
        findViolations(`const a = <x ${attribute}="Text" />;`),
        attribute,
      ).toHaveLength(1);
    }
  });

  it('accepts a source that uses only copy.*', () => {
    const clean = [
      "import { copy } from '../copy';",
      'const a = (',
      '  <section aria-label={copy.room.title} title={copy.room.hint}>',
      '    <p>{copy.room.title}</p>',
      "    {' '}",
      '    <span aria-hidden="true">{copy.glyph.alarm}</span>',
      '  </section>',
      ');',
    ].join('\n');
    expect(findViolations(clean)).toEqual([]);
  });

  it('ignores whitespace-only JSX text and non-text attributes', () => {
    const source = [
      'const a = (',
      '  <div className="gs-room" data-notebook="open" role="region">',
      '    <b />',
      '  </div>',
      ');',
    ].join('\n');
    expect(findViolations(source)).toEqual([]);
  });

  for (const folder of FOLDERS) {
    it(`finds no literal text in src/ui/${folder}/`, () => {
      const dir = join(uiRoot, folder);
      const files = sourceFiles(dir);
      const found: string[] = [];
      for (const path of files) {
        const text = readFileSync(path, 'utf8');
        // A scan that parsed nothing would pass by finding nothing.
        const parsed = ts.createSourceFile(
          path,
          text,
          ts.ScriptTarget.Latest,
          true,
          ts.ScriptKind.TSX,
        );
        expect(parsed.statements.length, path).toBeGreaterThan(0);
        for (const v of findViolations(text, path)) {
          found.push(`${relative(uiRoot, path)}:${v.line} ${v.what}`);
        }
      }
      expect(found).toEqual([]);
    });
  }

  it('finds component files with the same walk it uses on the room folders', () => {
    // The walk must not pass by finding nothing: it finds the existing panels.
    expect(sourceFiles(join(uiRoot, 'panels')).length).toBeGreaterThan(0);
    expect(sourceFiles(join(uiRoot, 'does-not-exist'))).toEqual([]);
  });

  it('reaches files below room/, such as room/witness/', () => {
    const found = sourceFiles(join(uiRoot, 'room')).map((path) =>
      relative(uiRoot, path).split(/[\\/]/).join('/'),
    );
    expect(found).toContain('room/witness/MachineCard.tsx');
  });
});
