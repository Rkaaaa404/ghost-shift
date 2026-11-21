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
