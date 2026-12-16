import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();
const RESTRICTED_IMPORTS = '@typescript-eslint/no-restricted-imports';

async function violations(code: string, filePath = 'engine/index.ts'): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((message) => message.ruleId ?? message.message);
}

// Guards the guard: a config change must not silently open the engine boundary.
describe('engine boundary', { timeout: 30_000 }, () => {
  it.each([
    ["import '../ui/main';", RESTRICTED_IMPORTS],
    ["export * from '../../ui';", RESTRICTED_IMPORTS],
    ["import 'vite';", RESTRICTED_IMPORTS],
    ["export const ui = import('../ui/main');", 'no-restricted-syntax'],
    ['export const title = document.title;', 'no-restricted-globals'],
    ['export const roll = Math.random();', 'no-restricted-properties'],
    ['export const now = Date.now();', 'no-restricted-properties'],
    ['export const today = new Date();', 'no-restricted-syntax'],
  ])('rejects %s', async (code, rule) => {
    expect(await violations(code)).toContain(rule);
  });

  it('allows zod and relative engine imports', async () => {
    expect(await violations("export { z } from 'zod';\nexport * from './shared';")).toEqual([]);
  });
});

// Guards the module boundaries of ARCHITECTURE.md.
describe('context boundaries', { timeout: 30_000 }, () => {
  it.each([
    ['a file of another context', "export { square } from '../shared/math';", 'engine/racing/x.ts'],
    ['a context its own index', "export { simulateRace } from '.';", 'engine/racing/x.ts'],
    ['a context it may not depend on', "export { ageIn } from '../driver';", 'engine/racing/x.ts'],
    [
      'the code of a later aggregate root',
      "export { worldSchema } from '../world';",
      'engine/racing/x.ts',
    ],
    ['a context above it', "export { careerStats } from '../stats';", 'engine/season/x.ts'],
    [
      'test helpers outside a test',
      "export { fakeWorld } from '../testing/fakeWorld';",
      'engine/team/x.ts',
    ],
    [
      "a context's file from the engine index",
      "export { ageIn } from './driver/ageing';",
      'engine/index.ts',
    ],
    [
      "a context's file from a test",
      "export { ageIn } from '../driver/ageing';",
      'engine/market/x.test.ts',
    ],
    [
      "a context's file from a script",
      "export { ageIn } from '../engine/driver/ageing';",
      'scripts/x.ts',
    ],
  ])('rejects importing %s', async (_label, code, filePath) => {
    expect(await violations(code, filePath)).toContain(RESTRICTED_IMPORTS);
  });

  it.each([
    ['a context it depends on', "export { ageIn } from '../driver';", 'engine/market/x.ts'],
    [
      'the types of an aggregate root',
      "export type { World } from '../world';",
      'engine/racing/x.ts',
    ],
    ['a file of its own', "export { square } from './math';", 'engine/shared/x.ts'],
    ['a context from a script', "export { ageIn } from '../engine/driver';", 'scripts/x.ts'],
  ])('allows importing %s', async (_label, code, filePath) => {
    expect(await violations(code, filePath)).toEqual([]);
  });
});

describe('UI boundaries', { timeout: 30_000 }, () => {
  it.each([
    ['another feature', "export { Standings } from '../standings';", 'ui/features/calendar/x.ts'],
    [
      'the app from a feature',
      "export { gameStore } from '../../app/gameStore';",
      'ui/features/calendar/x.ts',
    ],
    [
      'the save layer from a feature',
      "export { openSaveSlot } from '../../save';",
      'ui/features/calendar/x.ts',
    ],
    ['a feature from shared', "export { Calendar } from '../features/calendar';", 'ui/shared/x.ts'],
    [
      'a feature from the save layer',
      "export { Calendar } from '../features/calendar';",
      'ui/save/x.ts',
    ],
    [
      "a feature's file from the app",
      "export { Calendar } from '../features/calendar/Calendar';",
      'ui/app/x.ts',
    ],
    [
      'an engine context',
      "export { careerStats } from '../../../engine/stats';",
      'ui/features/history/x.ts',
    ],
  ])('rejects importing %s', async (_label, code, filePath) => {
    expect(await violations(code, filePath)).toContain(RESTRICTED_IMPORTS);
  });

  it.each([
    ['a feature from the app', "export { Calendar } from '../features/calendar';", 'ui/app/x.ts'],
    [
      'shared code from a feature',
      "export { Table } from '../../shared/components/Table';",
      'ui/features/calendar/x.ts',
    ],
    [
      "the engine's public API",
      "export { careerStats } from '../../../engine';",
      'ui/features/history/x.ts',
    ],
    [
      'a file of its own feature',
      "export { calendarView } from './calendarView';",
      'ui/features/calendar/x.ts',
    ],
  ])('allows importing %s', async (_label, code, filePath) => {
    expect(await violations(code, filePath)).toEqual([]);
  });
});
