import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import prettier from 'eslint-config-prettier/flat';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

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
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!zod$|\\.{1,2}(/|$))',
              message: 'The engine may only import its own modules and zod.',
            },
            {
              regex: '^\\..*/ui(/|$)',
              message: 'The engine must not depend on the UI.',
            },
          ],
        },
      ],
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
        { object: 'Math', property: 'random', message: 'Use the seeded PRNG (engine/rng.ts).' },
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
          message: 'May differ between engines: use the helpers in engine/math.ts.',
        })),
      ],
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression', message: 'No dynamic imports in the engine.' },
        {
          selector: "BinaryExpression[operator='**'], AssignmentExpression[operator='**=']",
          message: 'May differ between engines: use square or portablePow2 from engine/math.ts.',
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'The engine must be deterministic.',
        },
      ],
    },
  },
  prettier,
);
