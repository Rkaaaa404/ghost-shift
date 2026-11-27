import { ESLint } from 'eslint';
import { describe, expect, it, vi } from 'vitest';

/** The first lint call loads the whole ESLint config, which exceeds 5 s when the full suite runs in parallel. */
vi.setConfig({ testTimeout: 60_000 });

const eslint = new ESLint();

async function errorCount(code: string, filePath: string): Promise<number> {
  const [result] = await eslint.lintText(code, { filePath });
  return result?.errorCount ?? 0;
}

const SIM_FILE = 'src/sim/fixture.ts';

describe('sim/engine purity lint rules', () => {
  it.each([
    ['Math.random()', 'export const x = Math.random();\n'],
    ['Date.now()', 'export const x = Date.now();\n'],
    ['new Date()', 'export const x = new Date();\n'],
    ["import 'react'", "import 'react';\n"],
  ])('rejects %s in src/sim', async (_name, code) => {
    expect(await errorCount(code, SIM_FILE)).toBeGreaterThanOrEqual(1);
  });

  it('accepts clean code in src/sim', async () => {
    expect(await errorCount('export const x = 1 + 1;\n', SIM_FILE)).toBe(0);
  });

  it.each([
    ['process', 'export const x = process.env;\n'],
    ['Buffer', 'export const x = Buffer.from([1]);\n'],
    ['require', 'export const x = require("x");\n'],
    ['__dirname', 'export const x = __dirname;\n'],
    [
      "import 'node:crypto'",
      "import { createHash } from 'node:crypto';\nexport const x = createHash;\n",
    ],
    [
      "import 'crypto'",
      "import { createHash } from 'crypto';\nexport const x = createHash;\n",
    ],
    [
      "import 'fs'",
      "import { readFileSync } from 'fs';\nexport const x = readFileSync;\n",
    ],
  ])(
    'rejects Node API %s in non-test src/sim and src/engine files',
    async (_name, code) => {
      expect(await errorCount(code, SIM_FILE)).toBeGreaterThanOrEqual(1);
      expect(
        await errorCount(code, 'src/engine/fixture.ts'),
      ).toBeGreaterThanOrEqual(1);
    },
  );

  it.each(['src/sim/fixture.test.ts', 'src/sim/fixture.pbt.test.ts'])(
    'allows node:crypto in %s',
    async (filePath) => {
      const code =
        "import { createHash } from 'node:crypto';\nexport const x = createHash;\n";
      expect(await errorCount(code, filePath)).toBe(0);
    },
  );

  it('still rejects Math.random in test files under src/sim', async () => {
    expect(
      await errorCount(
        'export const x = Math.random();\n',
        'src/sim/fixture.test.ts',
      ),
    ).toBeGreaterThanOrEqual(1);
  });
});

describe('server/client split lint rules', () => {
  const sdk = "import '@google/genai';\n";

  it.each(['src/ui/x.ts', 'src/engine/narrator/x.ts'])(
    'rejects the Gemini SDK in %s',
    async (filePath) => {
      expect(await errorCount(sdk, filePath)).toBeGreaterThanOrEqual(1);
    },
  );

  it('rejects a Gemini SDK subpath import in src/ui', async () => {
    expect(
      await errorCount("import '@google/genai/web';\n", 'src/ui/x.ts'),
    ).toBeGreaterThanOrEqual(1);
  });

  it('accepts the Gemini SDK in api/_lib and scripts', async () => {
    expect(await errorCount(sdk, 'api/_lib/x.ts')).toBe(0);
    expect(await errorCount(sdk, 'scripts/x.ts')).toBe(0);
  });

  it('rejects process in src/engine/narrator but accepts it in api/_lib and scripts', async () => {
    const code = 'export const x = process.env.X;\n';
    expect(
      await errorCount(code, 'src/engine/narrator/x.ts'),
    ).toBeGreaterThanOrEqual(1);
    expect(await errorCount(code, 'api/_lib/x.ts')).toBe(0);
    expect(await errorCount(code, 'scripts/x.ts')).toBe(0);
  });

  it('rejects importing UI code from api/_lib', async () => {
    expect(
      await errorCount("import '../../src/ui/x';\n", 'api/_lib/x.ts'),
    ).toBeGreaterThanOrEqual(1);
  });

  it('rejects importing scripts from api', async () => {
    expect(
      await errorCount("import '../scripts/x';\n", 'api/x.ts'),
    ).toBeGreaterThanOrEqual(1);
  });
});

describe('investigation-ui lint rules', () => {
  it.each([
    [
      'react in src/ui',
      "import { useState } from 'react';\nexport const x = useState;\n",
      'src/ui/x.tsx',
    ],
    [
      'react-dom/client in src/main.tsx',
      "import { createRoot } from 'react-dom/client';\nexport const x = createRoot;\n",
      'src/main.tsx',
    ],
    [
      'a dynamic import of the scene',
      "export const load = () => import('../scene/index');\n",
      'src/ui/x.tsx',
    ],
    [
      'the sim barrel',
      "import { runCase } from '../sim';\nexport const x = runCase;\n",
      'src/ui/x.ts',
    ],
    [
      'the sim barrel by index',
      "import { runCase } from '../sim/index';\nexport const x = runCase;\n",
      'src/ui/x.ts',
    ],
    [
      'the engine barrel',
      "import { check } from '../engine';\nexport const x = check;\n",
      'src/ui/x.ts',
    ],
    [
      'the worker handler in a UI test',
      "import { createWorkerHandler } from '../../sim/plc/worker-handler';\nexport const x = createWorkerHandler;\n",
      'src/ui/data/x.test.ts',
    ],
    [
      'test-support in a UI test',
      "import '../test-support/ledgers';\n",
      'src/ui/data/x.test.ts',
    ],
    [
      'the request-body builder in a contract test',
      "import '../../src/ui/narration/request-body';\n",
      'tests/contract/x.ts',
    ],
    [
      'api/_lib/request in a contract test',
      "import '../../api/_lib/request';\n",
      'tests/contract/x.ts',
    ],
  ])('accepts %s', async (_name, code, filePath) => {
    expect(await errorCount(code, filePath)).toBe(0);
  });

  it.each([
    [
      'api/_lib/request in src/ui',
      "import '../../api/_lib/request';\n",
      'src/ui/x.ts',
    ],
    [
      'a static scene import in src/ui',
      "import { S } from '../scene/x';\nexport const x = S;\n",
      'src/ui/x.tsx',
    ],
    [
      'a deep sim import in src/ui',
      "import { plc } from '../sim/plc/plc';\nexport const x = plc;\n",
      'src/ui/x.ts',
    ],
    [
      'a deep engine import in src/ui',
      "import { c } from '../engine/checker/check';\nexport const x = c;\n",
      'src/ui/x.ts',
    ],
    [
      'the worker handler in non-test UI code',
      "import { createWorkerHandler } from '../../sim/plc/worker-handler';\nexport const x = createWorkerHandler;\n",
      'src/ui/data/x.ts',
    ],
    [
      'test-support in non-test UI code',
      "import '../test-support/ledgers';\n",
      'src/ui/data/x.ts',
    ],
    ['react in src/engine', "import 'react';\n", 'src/engine/x.ts'],
    [
      'the request handler in a contract test',
      "import '../../api/_lib/handler';\n",
      'tests/contract/x.ts',
    ],
    [
      'another UI module in a contract test',
      "import '../../src/ui/App';\n",
      'tests/contract/x.ts',
    ],
  ])('rejects %s', async (_name, code, filePath) => {
    expect(await errorCount(code, filePath)).toBeGreaterThanOrEqual(1);
  });
});

describe('investigation-scene lint rules', () => {
  it.each([
    [
      'react',
      "import { useRef } from 'react';\nexport const x = useRef;\n",
      'src/scene/x.tsx',
    ],
    [
      'three',
      "import { Mesh } from 'three';\nexport const x = Mesh;\n",
      'src/scene/x.ts',
    ],
    [
      'three addons',
      "import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';\nexport const x = mergeGeometries;\n",
      'src/scene/x.ts',
    ],
    [
      '@react-three/fiber',
      "import { Canvas } from '@react-three/fiber';\nexport const x = Canvas;\n",
      'src/scene/x.tsx',
    ],
    [
      'import type from ui/scene-model',
      "import type { SceneProps } from '../ui/scene-model';\nexport type X = SceneProps;\n",
      'src/scene/x.tsx',
    ],
    [
      'import type from the sim barrel',
      "import type { Witness } from '../sim';\nexport type X = Witness;\n",
      'src/scene/x.ts',
    ],
    [
      'import type from the sim barrel index in a subfolder',
      "import type { Witness } from '../../sim/index';\nexport type X = Witness;\n",
      'src/scene/a/x.ts',
    ],
    [
      'a value import from ui/scene-model in a test',
      "import { deriveSceneViewModel } from '../ui/scene-model';\nexport const x = deriveSceneViewModel;\n",
      'src/scene/x.test.ts',
    ],
    [
      'a value import from the sim barrel in a test',
      "import { runCase } from '../sim';\nexport const x = runCase;\n",
      'src/scene/x.test.ts',
    ],
    [
      'src/data in a test',
      "import { CASE_1_BANDS } from '../data/cases/case-1/scenario';\nexport const x = CASE_1_BANDS;\n",
      'src/scene/x.test.ts',
    ],
    [
      'node:fs in a test',
      "import { readFileSync } from 'node:fs';\nexport const x = readFileSync;\n",
      'src/scene/x.test.ts',
    ],
  ])('accepts %s', async (_name, code, filePath) => {
    expect(await errorCount(code, filePath)).toBe(0);
  });

  it.each([
    [
      'a value import from ui/scene-model',
      "import { deriveSceneViewModel } from '../ui/scene-model';\nexport const x = deriveSceneViewModel;\n",
      'src/scene/x.tsx',
    ],
    [
      'another ui module',
      "import type { X } from '../ui/copy';\nexport type Y = X;\n",
      'src/scene/x.ts',
    ],
    [
      'another ui module (App)',
      "import type { X } from '../ui/App';\nexport type Y = X;\n",
      'src/scene/x.tsx',
    ],
    [
      'a value import from the sim barrel',
      "import { runCase } from '../sim';\nexport const x = runCase;\n",
      'src/scene/x.ts',
    ],
    [
      'a deep sim import',
      "import type { L } from '../sim/historian/ledger';\nexport type X = L;\n",
      'src/scene/x.ts',
    ],
    ['src/engine', "import '../engine';\n", 'src/scene/x.ts'],
    [
      'src/data',
      "import { CASE_1_BANDS } from '../data/cases/case-1/scenario';\nexport const x = CASE_1_BANDS;\n",
      'src/scene/x.ts',
    ],
    ['api/', "import '../../api/_lib/request';\n", 'src/scene/x.ts'],
    ['scripts/', "import '../../scripts/x';\n", 'src/scene/x.ts'],
    ['planning/', "import '../../planning/x';\n", 'src/scene/x.ts'],
    ['the Gemini SDK', "import '@google/genai';\n", 'src/scene/x.ts'],
    ['drei', "import '@react-three/drei';\n", 'src/scene/x.ts'],
    ['react-dom', "import 'react-dom';\n", 'src/scene/x.ts'],
    ['node:fs', "import 'node:fs';\n", 'src/scene/x.ts'],
    ['src/engine in a test', "import '../engine';\n", 'src/scene/x.test.ts'],
    [
      'another ui module in a test',
      "import type { X } from '../ui/copy';\nexport type Y = X;\n",
      'src/scene/x.test.ts',
    ],
  ])('rejects %s', async (_name, code, filePath) => {
    expect(await errorCount(code, filePath)).toBeGreaterThanOrEqual(1);
  });
});

describe('scene test-support lint rules', () => {
  it('accepts node:fs in src/scene/test-support', async () => {
    const code =
      "import { readFileSync } from 'node:fs';\nexport const x = readFileSync;\n";
    expect(await errorCount(code, 'src/scene/test-support/x.ts')).toBe(0);
  });

  it('still rejects node:fs in shipped src/scene files', async () => {
    const code =
      "import { readFileSync } from 'node:fs';\nexport const x = readFileSync;\n";
    expect(await errorCount(code, 'src/scene/x.ts')).toBeGreaterThanOrEqual(1);
  });

  it('still rejects src/engine imports in src/scene/test-support', async () => {
    expect(
      await errorCount("import '../engine';\n", 'src/scene/test-support/x.ts'),
    ).toBeGreaterThanOrEqual(1);
  });
});
