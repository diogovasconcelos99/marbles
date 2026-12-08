import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

async function violations(code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: 'engine/index.ts' });
  return (result?.messages ?? []).map((message) => message.ruleId ?? message.message);
}

// Guards the guard: a config change must not silently open the engine boundary.
describe('engine boundary', { timeout: 30_000 }, () => {
  it.each([
    ["import '../ui/main';", 'no-restricted-imports'],
    ["export * from '../../ui';", 'no-restricted-imports'],
    ["import 'vite';", 'no-restricted-imports'],
    ["export const ui = import('../ui/main');", 'no-restricted-syntax'],
    ['export const title = document.title;', 'no-restricted-globals'],
    ['export const roll = Math.random();', 'no-restricted-properties'],
    ['export const now = Date.now();', 'no-restricted-properties'],
    ['export const today = new Date();', 'no-restricted-syntax'],
  ])('rejects %s', async (code, rule) => {
    expect(await violations(code)).toContain(rule);
  });

  it('allows zod and relative engine imports', async () => {
    expect(await violations("export { z } from 'zod';\nexport * from './rng';")).toEqual([]);
  });
});
