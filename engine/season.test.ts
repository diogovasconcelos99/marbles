import { describe, expect, it } from 'vitest';
import { seasonSchema } from './domain';
import { simulateQualifying } from './race';
import { createRng } from './rng';
import {
  createSeason,
  driversOfTeam,
  isSeasonComplete,
  lastSeasonsRaced,
  runNextRace,
  simulateSeason,
  teamOfDriver,
  teamsOf,
} from './season';
import { loadSeedWorld } from './seed';

const world = loadSeedWorld();

describe('season loop', () => {
  it('starts with the whole calendar ahead and form for every team and driver', () => {
    const { season } = createSeason(world, 2026, createRng(1));

    expect(season.calendar).toEqual(world.circuits.map((c) => c.id));
    expect(season.results).toEqual([]);
    expect(Object.keys(season.form.teams)).toHaveLength(world.teams.length);
    expect(Object.keys(season.form.drivers)).toHaveLength(world.drivers.length);
  });

  it('rolls form and ratings only for drivers on the grid, so retired drivers draw nothing', () => {
    const [first] = world.drivers;
    if (!first) throw new Error('Seed world is empty');
    const retired = { ...first, id: 'retired-driver', retiredAfter: 2025 };
    const withRetiree = { ...world, drivers: [...world.drivers, retired] };

    const { season, rng } = createSeason(withRetiree, 2026, createRng(1));
    const plain = createSeason(world, 2026, createRng(1));

    expect(season.form.drivers).not.toHaveProperty('retired-driver');
    expect(season.ratings.race).not.toHaveProperty('retired-driver');
    expect(season).toEqual(plain.season);
    expect(rng).toEqual(plain.rng);
  });

  it("treats a free agent who shares a team's id as a free agent, not as on the grid", () => {
    const [first] = world.drivers;
    const [team] = world.teams;
    if (!first || !team) throw new Error('Seed world is empty');
    const namesake = { ...first, id: team.id, racePace: 81.5, qualifyingPace: 82.5 };

    const { season } = createSeason(
      { ...world, drivers: [...world.drivers, namesake] },
      2026,
      createRng(1),
    );

    expect(season.ratings.freeAgents).toEqual({ [team.id]: { race: 81.5, qualifying: 82.5 } });
    expect(season.ratings.race).not.toHaveProperty(team.id);
    expect(season.form.drivers).not.toHaveProperty(team.id);
  });

  it('records the paces of active drivers without a seat, and of nobody else', () => {
    const [first] = world.drivers;
    if (!first) throw new Error('Seed world is empty');
    const freeAgent = { ...first, id: 'free-agent', racePace: 81.5, qualifyingPace: 82.5 };
    const retired = { ...first, id: 'retired-driver', retiredAfter: 2025 };
    const withOffGrid = { ...world, drivers: [...world.drivers, freeAgent, retired] };

    const { season } = createSeason(withOffGrid, 2026, createRng(1));

    expect(season.ratings.freeAgents).toEqual({
      'free-agent': { race: 81.5, qualifying: 82.5 },
    });
    expect(season.ratings.race).not.toHaveProperty('free-agent');
  });

  it('runs every race in calendar order and yields a valid season', () => {
    const { season } = simulateSeason(world, 2026, createRng(1));

    expect(isSeasonComplete(season)).toBe(true);
    expect(season.results.map((r) => r.circuitId)).toEqual(season.calendar);
    expect(seasonSchema.safeParse(season).success).toBe(true);
  });

  it('gives identical results for the same seed, and different ones for another', () => {
    const first = simulateSeason(world, 2026, createRng(42));

    expect(simulateSeason(world, 2026, createRng(42))).toEqual(first);
    expect(simulateSeason(world, 2026, createRng(43)).season).not.toEqual(first.season);
  });

  it('rolls no offsets when season form is switched off', () => {
    const flat = { ...world, balance: { ...world.balance, seasonForm: 0 } };
    const { season } = createSeason(flat, 2026, createRng(1));

    const offsets = [...Object.values(season.form.teams), ...Object.values(season.form.drivers)];
    expect(offsets.every((offset) => Math.abs(offset) === 0)).toBe(true);
  });

  it("records each driver's race and qualifying pace when the season starts", () => {
    const { season } = createSeason(world, 2026, createRng(1));

    for (const driver of world.drivers) {
      expect(season.ratings.race[driver.id]).toBe(driver.racePace);
      expect(season.ratings.qualifying[driver.id]).toBe(driver.qualifyingPace);
    }
  });

  it('qualifies before each race and starts it from that grid', () => {
    const start = createSeason(world, 2026, createRng(1));
    const qualifying = simulateQualifying({
      ...start.season,
      balance: world.balance,
      rng: start.rng,
    });
    const { season } = runNextRace(world, start.season, start.rng);

    expect(season.results[0]?.grid).toEqual(qualifying.grid);
  });

  it('refuses to race past the end of the calendar', () => {
    const done = simulateSeason(world, 2026, createRng(1));
    expect(() => runNextRace(world, done.season, done.rng)).toThrow(RangeError);
  });
});

describe('season lookups', () => {
  const season = {
    entries: [
      { driverId: 'ana', teamId: 'alpha' },
      { driverId: 'carl', teamId: 'beta' },
      { driverId: 'bea', teamId: 'alpha' },
    ],
  };

  it("finds a driver's team, undefined when not entered", () => {
    expect(teamOfDriver(season, 'bea')).toBe('alpha');
    expect(teamOfDriver(season, 'nobody')).toBeUndefined();
  });

  it("lists a team's drivers and every team, in entry order", () => {
    expect(driversOfTeam(season, 'alpha')).toEqual(['ana', 'bea']);
    expect(driversOfTeam(season, 'gamma')).toEqual([]);
    expect(teamsOf(season)).toEqual(['alpha', 'beta']);
  });
});

describe('lastSeasonsRaced', () => {
  it("gives each driver's latest season entered, whatever the order of the seasons", () => {
    const season = (year: number, driverIds: readonly string[]) => ({
      ...createSeason(world, year, createRng(1)).season,
      entries: driverIds.map((driverId) => ({ driverId, teamId: 'mercedes' })),
    });

    expect(
      lastSeasonsRaced([season(2028, ['a']), season(2026, ['a', 'b']), season(2027, ['b'])]),
    ).toEqual(
      new Map([
        ['a', 2028],
        ['b', 2027],
      ]),
    );
  });
});

describe('createSeason entries', () => {
  it("enters the world's seats without their contracts", () => {
    const { season } = createSeason(world, 2026, createRng(1));
    expect(season.entries).toEqual(
      world.entries.map(({ driverId, teamId }) => ({ driverId, teamId })),
    );
  });
});
