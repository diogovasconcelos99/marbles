import { describe, expect, it } from 'vitest';
import { strategyCodeSchema, type Strategy } from './schema';
import { strategyCode, strategyOfCode } from './strategyCode';

const twoStops: Strategy = {
  startingCompound: 'soft',
  stops: [
    { lap: 18, compound: 'medium' },
    { lap: 40, compound: 'hard' },
  ],
};

describe('strategyCode', () => {
  it('writes the starting compound, then each stop as its in-lap and compound', () => {
    expect(strategyCode(twoStops)).toBe('S18M40H');
    expect(strategyCode({ startingCompound: 'medium', stops: [] })).toBe('M');
  });

  it('writes codes the schema accepts', () => {
    expect(strategyCodeSchema.safeParse(strategyCode(twoStops)).success).toBe(true);
  });
});

describe('strategyOfCode', () => {
  it('reads back the strategy a code was written from', () => {
    expect(strategyOfCode('S18M40H')).toEqual(twoStops);
    expect(strategyOfCode('H')).toEqual({ startingCompound: 'hard', stops: [] });
  });

  it.each(['', 'X', '18M', 'M18', 'M0H', 'M18X', 'm18h', 'M 18H'])(
    'refuses "%s", which is not a strategy code',
    (code) => {
      expect(strategyCodeSchema.safeParse(code).success).toBe(false);
      expect(() => strategyOfCode(code)).toThrow(/not a strategy code/);
    },
  );
});
