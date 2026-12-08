import { describe, expect, it } from 'vitest';
import { loadSeedWorld } from '../engine';
import { teamOptions } from './driverOptions';

describe('teamOptions', () => {
  const world = loadSeedWorld();
  const options = teamOptions(world);

  it('offers every driver on the grid exactly once', () => {
    const offered = options.flatMap((team) => team.drivers.map((driver) => driver.driverId));

    expect(offered.sort()).toEqual(world.entries.map((e) => e.driverId).sort());
  });

  it('pairs each team with its own drivers and ratings', () => {
    const mercedes = options.find((team) => team.teamId === 'mercedes');

    expect(mercedes?.drivers.map((d) => d.driverId)).toEqual(['george-russell', 'kimi-antonelli']);
    expect(mercedes?.carRating).toBe(world.teams.find((t) => t.id === 'mercedes')?.carRating);
  });
});
