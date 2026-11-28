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

// UI blocks: react and react-dom are allowed; the Gemini SDK, api/, scripts/, planning/,
// scene (static), tests/ and deep sim/engine imports are not.
const uiImportPaths = ['@google/genai'];
const uiImportGroups = [
  '**/api/**',
  '**/scripts/**',
  '**/planning/**',
  '**/scene/**',
  '**/tests/**',
  '@google/genai/*',
  'react/*',
];

const nodeBuiltinNames = builtinModules.filter((name) => !name.startsWith('_'));

// investigation-scene (D8) import rules; applied in the src/scene blocks at the end of this file.
const scenePaths = ['@google/genai', 'react-dom'];
const scenePatterns = [
  {
    group: [
      '**/api/**',
      '**/scripts/**',
      '**/planning/**',
      '**/tests/**',
      '@google/genai/*',
      'react-dom/*',
      'react/*',
    ],
  },
  {
    regex: '(^|/)engine(/|$)',
    message: 'src/scene may not import src/engine.',
  },
  {
    regex: '(^|/)ui/(?!scene-model$).+',
    message: 'src/scene may only import type from src/ui/scene-model.',
  },
  { regex: '(^|/)sim/(?!index$).+', message: 'Use the src/sim barrel.' },
  {
    regex: '^@react-three/(?!fiber$)',
    message: 'Only @react-three/fiber (scene D1).',
  },
];
// Shipped files only; test files may import these as values (D16).
const sceneShippedOnly = [
  {
    regex: '(^|/)ui/scene-model$',
    allowTypeImports: true,
    message: 'Use import type for src/ui/scene-model.',
  },
  {
    regex: '(^|/)sim(/index)?$',
    allowTypeImports: true,
    message: 'Use import type for the src/sim barrel.',
  },
  { regex: '(^|/)data(/|$)', message: 'src/scene may not import src/data.' },
  { regex: '^node:', message: 'No Node APIs in shipped scene code.' },
];

export default tseslint.config(
  { ignores: ['dist', 'dist-server', 'node_modules', 'planning', 'coverage'] },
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
    files: ['api/**/*.ts', 'scripts/**/*.ts', 'server/**/*.ts'],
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
  {
    // UI app code: barrels only from sim/engine, no api/scripts/scene/tests/test-support.
    // Dynamic import() is not covered, which is how SceneSlot reaches src/scene.
    files: ['src/ui/**/*.ts', 'src/ui/**/*.tsx', 'src/main.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: uiImportPaths,
          patterns: [
            { group: uiImportGroups },
            { regex: '(^|/)sim/(?!index$).+' },
            { regex: '(^|/)engine/(?!index$).+' },
            { regex: '(^|/)test-support(/|$)' },
          ],
        },
      ],
    },
  },
  {
    // UI test files and test-support helpers: may use test-support and the worker handler.
    files: [
      'src/ui/**/*.test.ts',
      'src/ui/**/*.test.tsx',
      'src/ui/test-support/**/*.ts',
      'src/ui/test-support/**/*.tsx',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: uiImportPaths,
          patterns: [
            { group: uiImportGroups },
            { regex: '(^|/)sim/(?!index$|plc/worker-handler$).+' },
            { regex: '(^|/)engine/(?!index$).+' },
          ],
        },
      ],
    },
  },
  {
    // Contract tests: src/sim, src/engine, the request-body builder, test-support and api/_lib/request only.
    files: ['tests/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: uiImportPaths,
          patterns: [
            {
              regex:
                '(^|/)ui/(?!narration/request-body$|test-support/[^/]+$).+',
            },
            { regex: '(^|/)api/(?!_lib/request$).+' },
            {
              group: [
                '**/scripts/**',
                '**/planning/**',
                '**/scene/**',
                '@google/genai/*',
                'react/*',
              ],
            },
          ],
        },
      ],
    },
  },

  // investigation-scene (D8): react, three and @react-three/fiber; import type only from the sim barrel and ui/scene-model.
  {
    files: ['src/scene/**/*.ts', 'src/scene/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [...scenePaths, ...nodeBuiltinNames],
          patterns: [...scenePatterns, ...sceneShippedOnly],
        },
      ],
    },
  },
  {
    // Scene tests (D16): may also import values from the sim barrel, ui/scene-model and src/data, and Node APIs.
    files: ['src/scene/**/*.test.ts', 'src/scene/**/*.test.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: scenePaths, patterns: scenePatterns },
      ],
    },
  },
  {
    // scene-assets (Requirement 14.3): test-support helpers are test code and may import Node built-ins (node:fs).
    files: ['src/scene/test-support/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: scenePaths, patterns: scenePatterns },
      ],
    },
  },
);
