import { builtinModules } from 'node:module';
import eslint from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

const domGlobals = [
  'window',
  'document',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'localStorage',
  'sessionStorage',
  'navigator',
];
const nodeGlobals = ['process', 'Buffer', 'require', '__dirname'];

const restrictedGlobals = (names) =>
  names.map((name) => ({
    name,
    message: `'${name}' is not allowed in pure sim/engine code.`,
  }));

const baseImportPatterns = [
  '**/ui/**',
  '**/planning/**',
  'react/*',
  '**/api/**',
  '**/scene/**',
  '@google/genai/*',
];
const baseImportPaths = ['react', 'react-dom', '@google/genai'];

const serverImportPaths = ['react', 'react-dom'];
const serverImportPatterns = [
  '**/ui/**',
  '**/scene/**',
  '**/planning/**',
  'react/*',
  'react-dom/*',
];

const nodeBuiltinNames = builtinModules.filter((name) => !name.startsWith('_'));

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'planning', 'coverage'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    // Only api/ and scripts/ may import the Gemini SDK; no src code reaches into api/ or scene/ by path.
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: baseImportPaths, patterns: baseImportPatterns },
      ],
    },
  },
  {
    files: ['src/sim/**/*.ts', 'src/engine/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded PRNG.' },
        {
          object: 'Date',
          property: 'now',
          message: 'Use the simulated clock.',
        },
        {
          object: 'performance',
          property: 'now',
          message: 'Use the simulated clock.',
        },
        {
          object: 'crypto',
          property: 'getRandomValues',
          message: 'Use the seeded PRNG.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date']",
          message: 'Use the simulated clock.',
        },
        {
          selector: "CallExpression[callee.name='Date']",
          message: 'Use the simulated clock.',
        },
      ],
      'no-restricted-globals': ['error', ...restrictedGlobals(domGlobals)],
      'no-restricted-imports': [
        'error',
        { paths: baseImportPaths, patterns: baseImportPatterns },
      ],
    },
  },
  {
    // Node-only APIs are banned from shipped sim/engine code; tests may use them.
    files: ['src/sim/**/*.ts', 'src/engine/**/*.ts'],
    ignores: ['**/*.test.ts', '**/*.pbt.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...restrictedGlobals([...domGlobals, ...nodeGlobals]),
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [...baseImportPaths, ...nodeBuiltinNames],
          patterns: [...baseImportPatterns, 'node:*'],
        },
      ],
    },
  },
  {
    // Server-side code: Node APIs allowed; no UI, scene or planning imports.
    files: ['api/**/*.ts', 'scripts/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: serverImportPaths, patterns: serverImportPatterns },
      ],
    },
  },
  {
    // api/ may not reach into scripts/.
    files: ['api/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: serverImportPaths,
          patterns: [...serverImportPatterns, '**/scripts/**'],
        },
      ],
    },
  },
);
