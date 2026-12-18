/**
 * Regression net for the simulation: any change to ratings, tuning or race logic shows up as a
 * readable diff. If the change is intended, update with `npx vitest run -u` and commit the result.
 */
import { describe, expect, it } from 'vitest';
import {
  constructorStandings,
  createRng,
  driverStandings,
  loadSeedWorld,
  simulateSeason,
  type Standing,
} from '../engine';
import { BALANCE_TARGET, summarise } from '../scripts/stats';
import { LONG_TEST_TIMEOUT_MS } from './timeouts';

const world = loadSeedWorld();

const table = (rows: Standing[]) =>
  rows.map((row) => `${row.position}. ${row.id} ${row.points} pts, ${row.finishes[0] ?? 0} wins`);

describe('season snapshots', () => {
  const { season } = simulateSeason(world, 2026, createRng(2026));

  it('keeps every race of a seeded season', () => {
    const races = season.results.map((result) => {
      const podium = result.classified.slice(0, 3).map((car) => car.driverId);
      const out = result.retired.map((car) => car.driverId);
      const pole = result.grid[0]?.driverId ?? '-';
      return `${result.circuitId}: pole ${pole} | ${podium.join(', ')} | out: ${out.join(', ') || '-'}`;
    });

    expect(races).toMatchSnapshot();
  });

  it('keeps the final standings of that season', () => {
    expect({
      drivers: table(driverStandings(season, world.points)),
      constructors: table(constructorStandings(season, world.points)),
    }).toMatchSnapshot();
  });

  it('keeps the title spread over 500 seasons', { timeout: LONG_TEST_TIMEOUT_MS }, () => {
    const spread = summarise(world, 500, 1)
      .drivers.filter((driver) => driver.titleShare > 0)
      .map((driver) => `${driver.id} ${(driver.titleShare * 100).toFixed(1)}%`);

    expect(spread).toMatchSnapshot();
  });

  // The Milestone 1 target, asserted rather than only recorded: updating snapshots cannot skip it.
  it('meets the balance target', () => {
    const summary = summarise(world, 2000, 0);
    const champions = summary.drivers.filter((d) => d.titleShare > 0);
    const constructorChampions = summary.teams.filter((team) => team.titleShare > 0);

    expect(champions.length).toBeGreaterThanOrEqual(BALANCE_TARGET.minChampions);
    expect(champions[0]?.titleShare).toBeLessThanOrEqual(BALANCE_TARGET.maxTitleShare);
    expect(constructorChampions.length).toBeGreaterThanOrEqual(
      BALANCE_TARGET.minConstructorChampions,
    );
  }, 60_000);
});
