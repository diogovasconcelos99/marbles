import { describe, expect, it } from 'vitest';
import { loadSeedWorld } from '../engine';
import { summarise } from '../scripts/stats';

const world = loadSeedWorld();

describe('season summary', () => {
  const summary = summarise(world, 20, 1);

  it('hands out exactly one title and one win per race', () => {
    const titles = summary.drivers.reduce((sum, d) => sum + d.titleShare, 0);
    const wins = summary.drivers.reduce((sum, d) => sum + d.avgWins, 0);

    expect(titles).toBeCloseTo(1);
    expect(wins).toBeCloseTo(world.circuits.length);
  });

  it('is reproducible', () => {
    expect(summarise(world, 20, 1)).toEqual(summary);
  });
});
