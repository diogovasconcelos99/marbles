import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import prettier from 'eslint-config-prettier/flat';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import fs from 'node:fs';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/*
 * Module boundaries, described in ARCHITECTURE.md. The engine is split into contexts and the UI
 * into features. Outside a context or feature, only its index.ts may be imported.
 */

/*
 * Each engine context, with the contexts it may import at runtime: dependencies run one way only,
 * down this list.
 */
const ENGINE_CONTEXTS = {
  shared: [],
  racing: ['shared'],
  driver: ['shared'],
  team: ['shared'],
  market: ['shared', 'driver'],
  season: ['shared', 'racing', 'driver'],
  world: ['shared', 'racing', 'driver', 'team', 'market', 'season'],
  stats: ['shared', 'racing', 'season', 'world'],
  career: ['shared', 'racing', 'driver', 'team', 'market', 'season', 'world', 'stats'],
};
/*
 * The aggregate roots: any context may name their types, as engine functions take the whole world
 * or season, but only the contexts above may import their code.
 */
const AGGREGATE_ROOTS = ['world', 'season'];
const UI_FEATURES = fs.readdirSync(new URL('./ui/features', import.meta.url));

const either = (names) => `(${names.join('|')})`;
const contextNames = Object.keys(ENGINE_CONTEXTS);

const ENGINE_PURITY = [
  {
    regex: '^(?!zod$|\\.{1,2}(/|$))',
    message: 'The engine may only import its own modules and zod.',
  },
  { regex: '^\\..*/ui(/|$)', message: 'The engine must not depend on the UI.' },
];
const ENGINE_INDEX_ONLY = {
  regex: `^(\\.\\./)+${either(contextNames)}/.`,
  message: 'Import another context from its index.ts, never from one of its files.',
};

function restrictImports(patterns) {
  return { '@typescript-eslint/no-restricted-imports': ['error', { patterns }] };
}

function engineContextBlock(context, allowed) {
  const forbidden = contextNames.filter((name) => name !== context && !allowed.includes(name));
  const forbiddenRoots = forbidden.filter((name) => AGGREGATE_ROOTS.includes(name));
  const forbiddenOthers = forbidden.filter((name) => !AGGREGATE_ROOTS.includes(name));
  const message = `The ${context} context may only depend on: ${allowed.join(', ') || 'nothing'}. See ARCHITECTURE.md.`;
  return {
    files: [`engine/${context}/**/*.ts`],
    ignores: ['engine/**/*.test.ts'],
    rules: restrictImports([
      ...ENGINE_PURITY,
      ENGINE_INDEX_ONLY,
      { regex: '^\\.(/index)?$', message: "A context's own files must not import its index.ts." },
      { regex: '^\\.\\./testing(/|$)', message: 'Test helpers are for tests only.' },
      ...(forbiddenOthers.length
        ? [{ regex: `^\\.\\./${either(forbiddenOthers)}$`, message }]
        : []),
      ...(forbiddenRoots.length
        ? [
            {
              regex: `^\\.\\./${either(forbiddenRoots)}$`,
              allowTypeImports: true,
              message: `${message} Only the types of the aggregate roots (${AGGREGATE_ROOTS.join(', ')}) are open to every context.`,
            },
          ]
        : []),
    ]),
  };
}

const UI_ENGINE_API = {
  regex: '(^|/)engine/.',
  message: "The UI uses only the engine's public API: import from engine/index.ts.",
};
const UI_INDEX_ONLY = {
  regex: '^(\\.\\./)+(features/[^/]+|save)/.',
  message: 'Import a feature or the save layer from its index.ts, never from one of its files.',
};

const boundaries = [
  ...Object.entries(ENGINE_CONTEXTS).map(([context, allowed]) =>
    engineContextBlock(context, allowed),
  ),
  {
    files: ['engine/index.ts', 'engine/testing/**/*.ts'],
    rules: restrictImports([
      ...ENGINE_PURITY,
      { ...ENGINE_INDEX_ONLY, regex: `^(\\.{1,2}/)+${either(contextNames)}/.` },
    ]),
  },
  {
    files: ['engine/**/*.test.ts'],
    rules: restrictImports([ENGINE_INDEX_ONLY]),
  },
  {
    files: ['scripts/**/*.ts', 'tests/**/*.ts'],
    rules: restrictImports([
      {
        regex: `(^|/)engine/${either(contextNames)}/.`,
        message:
          "Import the engine or one of its contexts from an index.ts, never from a context's files.",
      },
    ]),
  },
  {
    files: ['ui/shared/**/*.{ts,tsx}'],
    rules: restrictImports([
      UI_ENGINE_API,
      {
        regex: '^(\\.\\./)+(features|save|app)(/|$)',
        message: 'ui/shared is for every feature, so it depends on none of them, nor on the app.',
      },
    ]),
  },
  ...UI_FEATURES.map((feature) => ({
    files: [`ui/features/${feature}/**/*.{ts,tsx}`],
    rules: restrictImports([
      UI_ENGINE_API,
      {
        regex: '^\\.\\./(?!\\.)',
        message: 'A feature must not depend on another feature: move what they share to ui/shared.',
      },
      {
        regex: '^(\\.\\./)+(save|app)(/|$)',
        message: 'A feature gets what it needs from the app through props, never by importing it.',
      },
    ]),
  })),
  {
    files: ['ui/save/**/*.{ts,tsx}'],
    rules: restrictImports([
      UI_ENGINE_API,
      {
        regex: '^(\\.\\./)+(features|app)(/|$)',
        message: 'The save layer must not depend on features or the app.',
      },
    ]),
  },
  {
    files: ['ui/app/**/*.{ts,tsx}', 'ui/testing/**/*.{ts,tsx}'],
    rules: restrictImports([UI_ENGINE_API, UI_INDEX_ONLY]),
  },
];

export default defineConfig(
  globalIgnores(['dist', 'coverage', '.github/modernize']),
  js.configs.recommended,
  tseslint.configs.strict,
  {
    // A comment over several lines is a /* */ block, not a run of // lines.
    plugins: { '@stylistic': stylistic },
    rules: { '@stylistic/multiline-comment-style': ['error', 'starred-block'] },
  },
  {
    files: ['ui/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['*.config.{js,ts}', 'scripts/**/*.ts', 'tests/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // The architecture boundary: the engine is pure and deterministic.
    files: ['engine/**/*.ts'],
    ignores: ['engine/**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'localStorage',
        'sessionStorage',
        'indexedDB',
        'fetch',
        'crypto',
        'performance',
        'setTimeout',
        'setInterval',
        'globalThis',
        'process',
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use the seeded PRNG (engine/shared/rng.ts).',
        },
        { object: 'Date', property: 'now', message: 'The engine must be deterministic.' },
        ...[
          'exp',
          'expm1',
          'log',
          'log1p',
          'log2',
          'log10',
          'pow',
          'cbrt',
          'hypot',
          'sin',
          'cos',
          'tan',
          'asin',
          'acos',
          'atan',
          'atan2',
          'sinh',
          'cosh',
          'tanh',
          'asinh',
          'acosh',
          'atanh',
        ].map((property) => ({
          object: 'Math',
          property,
          message: 'May differ between engines: use the helpers in engine/shared/math.ts.',
        })),
      ],
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression', message: 'No dynamic imports in the engine.' },
        {
          selector: "BinaryExpression[operator='**'], AssignmentExpression[operator='**=']",
          message:
            'May differ between engines: use square or portablePow2 from engine/shared/math.ts.',
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'The engine must be deterministic.',
        },
      ],
    },
  },
  ...boundaries,
  prettier,
);
