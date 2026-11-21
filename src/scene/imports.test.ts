import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';

/** P11: import boundary of src/scene (requirements 12.3, 13.4, 13.5). */

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const SCENE_DIR = join(ROOT, 'src', 'scene');
const SIM_BARREL = join(ROOT, 'src', 'sim');
const SCENE_MODEL = join(ROOT, 'src', 'ui', 'scene-model');

type RefKind = 'import' | 'export-from' | 'dynamic-import' | 'glob' | 'require';

interface Ref {
  kind: RefKind;
  /** `null` when the argument is not a string literal. */
  spec: string | null;
  typeOnly: boolean;
}

function scriptKind(fileName: string): ts.ScriptKind {
  return fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
}

/** Every module reference in a source text, found through the TypeScript compiler API. */
export function collectRefs(source: string, fileName: string): Ref[] {
  const sf = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(fileName),
  );
  const refs: Ref[] = [];
  const literal = (node: ts.Node | undefined): string | null =>
    node &&
    (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
      ? node.text
      : null;

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      let typeOnly = false;
      if (clause) {
        const named = clause.namedBindings;
        typeOnly =
          clause.isTypeOnly ||
          (clause.name === undefined &&
            named !== undefined &&
            ts.isNamedImports(named) &&
            named.elements.length > 0 &&
            named.elements.every((e) => e.isTypeOnly));
      }
      refs.push({
        kind: 'import',
        spec: literal(node.moduleSpecifier),
        typeOnly,
      });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const named = node.exportClause;
      const typeOnly =
        node.isTypeOnly ||
        (named !== undefined &&
          ts.isNamedExports(named) &&
          named.elements.length > 0 &&
          named.elements.every((e) => e.isTypeOnly));
      refs.push({
        kind: 'export-from',
        spec: literal(node.moduleSpecifier),
        typeOnly,
      });
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      refs.push({
        kind: 'require',
        spec: literal(node.moduleReference.expression),
        typeOnly: node.isTypeOnly,
      });
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (callee.kind === ts.SyntaxKind.ImportKeyword) {
        refs.push({
          kind: 'dynamic-import',
          spec: literal(node.arguments[0]),
          typeOnly: false,
        });
      } else if (ts.isIdentifier(callee) && callee.text === 'require') {
        refs.push({
          kind: 'require',
          spec: literal(node.arguments[0]),
          typeOnly: false,
        });
      } else if (
        ts.isPropertyAccessExpression(callee) &&
        callee.name.text === 'glob' &&
        ts.isMetaProperty(callee.expression) &&
        callee.expression.keywordToken === ts.SyntaxKind.ImportKeyword
      ) {
        const arg = node.arguments[0];
        const specs =
          arg && ts.isArrayLiteralExpression(arg)
            ? arg.elements.map((e) => literal(e))
            : [literal(arg)];
        for (const spec of specs)
          refs.push({ kind: 'glob', spec, typeOnly: false });
      }
    } else if (ts.isImportTypeNode(node)) {
      // `import('x').T` type position: counts as a type-only reference.
      const arg = node.argument;
      refs.push({
        kind: 'import',
        spec: ts.isLiteralTypeNode(arg) ? literal(arg.literal) : null,
        typeOnly: true,
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return refs;
}

const isTestFile = (file: string): boolean =>
  /\.test\.tsx?$/.test(file) || file.split(sep).includes('test-support');

const stripExt = (p: string): string => p.replace(/\.(tsx?|js)$/, '');

/** Violations of the 12.3 allow-list for one shipped scene file. */
export function sceneViolations(source: string, file: string): string[] {
  const out: string[] = [];
  for (const ref of collectRefs(source, file)) {
    const label = `${ref.kind} ${ref.spec ?? '<non-literal>'}`;
    if (
      ref.kind === 'dynamic-import' ||
      ref.kind === 'glob' ||
      ref.kind === 'require'
    ) {
      out.push(`${label}: not allowed in src/scene`);
      continue;
    }
    const spec = ref.spec;
    if (spec === null) {
      out.push(`${label}: non-literal module specifier`);
      continue;
    }
    if (spec === 'react' || spec === 'three' || spec === '@react-three/fiber')
      continue;
    if (spec.startsWith('three/addons/')) continue;
    if (spec.startsWith('.')) {
      const target = resolve(dirname(file), spec);
      const inScene =
        target === SCENE_DIR || target.startsWith(SCENE_DIR + sep);
      if (inScene) {
        if (target.split(sep).includes('test-support')) {
          out.push(`${label}: shipped file imports test-support`);
        }
        continue;
      }
      const base = stripExt(target);
      const isSim = base === SIM_BARREL || base === join(SIM_BARREL, 'index');
      const isModel = base === SCENE_MODEL;
      if ((isSim || isModel) && ref.typeOnly) continue;
      out.push(
        `${label}: ${isSim || isModel ? 'must be import type' : 'outside the allow-list'}`,
      );
      continue;
    }
    out.push(`${label}: outside the allow-list`);
  }
  return out;
}

/** Violations for a file outside src/scene (12.2, 13.4, 13.5). */
export function outsideViolations(source: string, file: string): string[] {
  const out: string[] = [];
  const inUi = file.startsWith(join(ROOT, 'src', 'ui') + sep);
  for (const ref of collectRefs(source, file)) {
    const spec = ref.spec;
    if (spec === null) continue;
    if (
      spec === 'three' ||
      spec.startsWith('three/') ||
      spec.startsWith('@react-three/')
    ) {
      out.push(`${ref.kind} ${spec}: three is for src/scene only`);
      continue;
    }
    if (!spec.startsWith('.')) continue;
    const target = resolve(dirname(file), spec);
    const reachesScene =
      target === SCENE_DIR || target.startsWith(SCENE_DIR + sep);
    if (!reachesScene) continue;
    const lazy = ref.kind === 'dynamic-import' || ref.kind === 'glob';
    if (!(inUi && lazy)) {
      out.push(
        `${ref.kind} ${spec}: src/scene is reachable only through a lazy import in src/ui`,
      );
    }
  }
  return out;
}

function walk(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.tsx?$/.test(name)) acc.push(full);
  }
  return acc;
}

describe('P11 import boundary', () => {
  it('every shipped file under src/scene imports only the 12.3 allow-list', () => {
    const files = walk(SCENE_DIR).filter((f) => !isTestFile(f));
    const problems = files.flatMap((f) =>
      sceneViolations(readFileSync(f, 'utf8'), f).map(
        (v) => `${relative(ROOT, f)}: ${v}`,
      ),
    );
    expect(problems).toEqual([]);
  });

  it('nothing outside src/scene imports three, and only src/ui reaches the scene, lazily', () => {
    const roots = [
      'src/ui',
      'src/sim',
      'src/engine',
      'src/data',
      'api',
      'scripts',
      'tests',
    ];
    const files = [
      ...roots.flatMap((r) => walk(join(ROOT, r))),
      join(ROOT, 'src', 'main.tsx'),
    ].filter(existsSync);
    const problems = files.flatMap((f) =>
      outsideViolations(readFileSync(f, 'utf8'), f).map(
        (v) => `${relative(ROOT, f)}: ${v}`,
      ),
    );
    expect(problems).toEqual([]);
  });

  describe('self-checks: each rule reports a banned import', () => {
    const f = join(SCENE_DIR, 'x.ts');
    const clean = [
      "import { useRef } from 'react';",
      "import { Mesh } from 'three';",
      "import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';",
      "import { Canvas } from '@react-three/fiber';",
      "import './scene.css';",
      "import { a } from './constants';",
      "import { a } from './materials/psx-material';",
      "import type { Witness } from '../sim';",
      "import { type Witness } from '../sim/index';",
      "import type { SceneProps } from '../ui/scene-model';",
      "export type { Witness } from '../sim';",
    ];
    it.each(clean)('accepts %s', (code) => {
      expect(sceneViolations(code, f)).toEqual([]);
    });

    const banned: [string, string][] = [
      [
        'a value import from the sim barrel',
        "import { runCase } from '../sim';",
      ],
      [
        'a deep sim import',
        "import type { L } from '../sim/historian/ledger';",
      ],
      [
        'a value import from ui/scene-model',
        "import { deriveSceneViewModel } from '../ui/scene-model';",
      ],
      ['another ui module', "import type { X } from '../ui/App';"],
      ['src/engine', "import '../engine';"],
      ['src/data', "import { c } from '../data/cases/case-1/scenario';"],
      ['react-dom', "import 'react-dom';"],
      ['drei', "import '@react-three/drei';"],
      ['the Gemini SDK', "import '@google/genai';"],
      ['a node builtin', "import 'node:fs';"],
      ['a re-export from a banned module', "export * from '../engine';"],
      [
        'a value re-export from the sim barrel',
        "export { runCase } from '../sim';",
      ],
      ['a dynamic import', "const m = import('./other');"],
      ['import.meta.glob', "const m = import.meta.glob('./*.ts');"],
      ['require', "const m = require('three');"],
      [
        'a shipped import of test-support',
        "import { arbModel } from './test-support/arbitraries';",
      ],
      ['a package outside the list', "import 'zustand';"],
    ];
    it.each(banned)('reports %s', (_name, code) => {
      expect(sceneViolations(code, f).length).toBeGreaterThanOrEqual(1);
    });

    it('treats a mixed type and value specifier list as a value import', () => {
      expect(
        sceneViolations("import { type Witness, runCase } from '../sim';", f)
          .length,
      ).toBeGreaterThanOrEqual(1);
    });

    it('reports three and a static scene import outside src/scene', () => {
      const ui = join(ROOT, 'src', 'ui', 'x.tsx');
      const eng = join(ROOT, 'src', 'engine', 'x.ts');
      expect(outsideViolations("import * as T from 'three';", ui)).toHaveLength(
        1,
      );
      expect(
        outsideViolations("import '@react-three/fiber';", eng),
      ).toHaveLength(1);
      expect(
        outsideViolations("import { Scene } from '../scene';", ui),
      ).toHaveLength(1);
      expect(
        outsideViolations("const m = import('../scene/index');", ui),
      ).toEqual([]);
      expect(
        outsideViolations(
          "const m = import.meta.glob('../scene/index.tsx');",
          ui,
        ),
      ).toEqual([]);
      expect(
        outsideViolations("const m = import('../scene/index');", eng),
      ).toHaveLength(1);
    });
  });
});
