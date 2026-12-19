import { beforeEach, describe, expect, it, vi } from 'vitest';
import { simulateQualifying, simulateRace } from '../racing';
import { byId, createRng, nextUint32 } from '../shared';
import { fakeWorld } from '../testing/fakeWorld';
import {
  createSeason,
  drawRaceSeed,
  driversOfTeam,
  isSeasonComplete,
  lastSeasonsRaced,
  prepareRaceWeekend,
  runNextRace,
  simulateSeason,
  teamOfDriver,
  teamsOf,
} from './season';

/*
 * Qualifying and races are mocked: these tests cover how a season is built and stepped through,
 * not how a race weekend plays out (qualifying.test.ts and race.test.ts do that). The PRNG stays
 * real, as the season rolls form and draws race seeds with it.
 */
vi.mock('../racing/qualifying');
vi.mock('../racing/race');

const world = fakeWorld;

beforeEach(() => {
  /* Qualifying reverses the entries, and the first entry, now last on the grid, sets no time. */
  vi.mocked(simulateQualifying).mockImplementation(({ entries }) => ({
    grid: [...entries].reverse(),
    failures: entries.slice(0, 1),
  }));
  vi.mocked(simulateRace).mockImplementation(({ circuit, grid, qualifyingFailures }) => ({
    circuitId: circuit.id,
    grid,
    classified: [...grid],
    retired: [],
    qualifyingFailures,
  }));
});

describe('createSeason', () => {
  it('starts with the whole calendar ahead and form for every driver on the grid', () => {
    const { season } = createSeason(world, 2026, createRng(1));

    expect(season.year).toBe(2026);
    expect(season.calendar).toEqual(world.circuits.map((c) => c.id));
    expect(season.results).toEqual([]);
    expect(Object.keys(season.form.drivers)).toEqual(world.entries.map((e) => e.driverId));
  });

  it("enters the world's seats without their contracts", () => {
    const { season } = createSeason(world, 2026, createRng(1));

    expect(season.entries).toEqual(
      world.entries.map(({ driverId, teamId }) => ({ driverId, teamId })),
    );
  });

  it('rolls form and ratings only for drivers on the grid, so retired drivers draw nothing', () => {
    const [first] = world.drivers;
    if (!first) throw new Error('Fake world is empty');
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
    if (!first || !team) throw new Error('Fake world is empty');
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
    if (!first) throw new Error('Fake world is empty');
    const freeAgent = { ...first, id: 'free-agent', racePace: 81.5, qualifyingPace: 82.5 };
    const retired = { ...first, id: 'retired-driver', retiredAfter: 2025 };
    const withOffGrid = { ...world, drivers: [...world.drivers, freeAgent, retired] };

    const { season } = createSeason(withOffGrid, 2026, createRng(1));

    expect(season.ratings.freeAgents).toEqual({
      'free-agent': { race: 81.5, qualifying: 82.5 },
    });
    expect(season.ratings.race).not.toHaveProperty('free-agent');
  });

  it("records each driver's race and qualifying pace, and each car's ratings", () => {
    const { season } = createSeason(world, 2026, createRng(1));

    for (const driver of world.drivers) {
      expect(season.ratings.race[driver.id]).toBe(driver.racePace);
      expect(season.ratings.qualifying[driver.id]).toBe(driver.qualifyingPace);
    }
    for (const team of world.teams) {
      expect(season.ratings.cars[team.id]).toEqual({
        carRating: team.carRating,
        reliability: team.reliability,
      });
    }
  });

  it('gives identical form for the same seed, and different form for another', () => {
    const first = createSeason(world, 2026, createRng(42));

    expect(createSeason(world, 2026, createRng(42))).toEqual(first);
    expect(createSeason(world, 2026, createRng(43)).season.form).not.toEqual(first.season.form);
  });

  it('rolls no offsets when season form is switched off', () => {
    const flat = { ...world, balance: { ...world.balance, seasonForm: 0 } };
    const { season } = createSeason(flat, 2026, createRng(1));

    const offsets = Object.values(season.form.drivers);
    expect(offsets.every((offset) => Math.abs(offset) === 0)).toBe(true);
  });
});

describe('runNextRace', () => {
  const start = createSeason(world, 2026, createRng(1));

  it('draws the race seed, qualifies on it, then races the next circuit from that grid and its failures', () => {
    const { season } = start;
    const rng = createRng(7);
    const raceSeed = nextUint32(rng);

    const step = runNextRace(world, season, rng);

    const weekend = {
      seed: raceSeed.value,
      balance: world.balance,
      entries: season.entries,
      form: season.form,
      ratings: season.ratings,
    };
    expect(simulateQualifying).toHaveBeenCalledExactlyOnceWith(weekend);
    const grid = [...season.entries].reverse();
    const qualifyingFailures = season.entries.slice(0, 1);
    expect(simulateRace).toHaveBeenCalledExactlyOnceWith({
      ...weekend,
      circuit: byId(world.circuits, season.calendar[0] ?? ''),
      grid,
      qualifyingFailures,
      playerStrategy: undefined,
    });
    expect(step.season.results).toEqual([
      { circuitId: season.calendar[0], grid, classified: grid, retired: [], qualifyingFailures },
    ]);
    expect(step.rng).toEqual(raceSeed.rng);
  });

  it("hands the race the player's plan, on the weekend prepareRaceWeekend works out", () => {
    const playerStrategy = {
      driverId: start.season.entries[0]?.driverId ?? '',
      strategy: {
        startingCompound: 'soft' as const,
        stops: [{ lap: 2, compound: 'hard' as const }],
      },
    };
    const { weekend } = prepareRaceWeekend(world, start.season, start.rng);

    runNextRace(world, start.season, start.rng, playerStrategy);
    const [input] = vi.mocked(simulateRace).mock.calls[0] ?? [];

    expect(input).toMatchObject({ ...weekend, playerStrategy });
  });

  it("hands the race the world's own circuit and balance, not copies", () => {
    runNextRace(world, start.season, start.rng);
    const [input] = vi.mocked(simulateRace).mock.calls[0] ?? [];

    expect(input?.circuit).toBe(world.circuits.find((c) => c.id === start.season.calendar[0]));
    expect(input?.balance).toBe(world.balance);
  });

  it('races the circuit after the last one raced', () => {
    const once = runNextRace(world, start.season, start.rng);

    runNextRace(world, once.season, once.rng);

    expect(vi.mocked(simulateRace).mock.calls[1]?.[0].circuit.id).toBe(start.season.calendar[1]);
  });

  it('refuses a calendar circuit the world does not have, without racing', () => {
    const elsewhere = { ...start.season, calendar: ['nowhere'] };

    expect(() => runNextRace(world, elsewhere, start.rng)).toThrow(RangeError);
    expect(simulateQualifying).not.toHaveBeenCalled();
  });

  it('refuses to race past the end of the calendar, without racing', () => {
    const done = simulateSeason(world, 2026, createRng(1));
    vi.mocked(simulateRace).mockClear();

    expect(() => runNextRace(world, done.season, done.rng)).toThrow(RangeError);
    expect(simulateRace).not.toHaveBeenCalled();
  });
});

describe('prepareRaceWeekend', () => {
  const start = createSeason(world, 2026, createRng(1));

  it('draws the race seed and qualifies on it, without racing', () => {
    const rng = createRng(7);
    const raceSeed = nextUint32(rng);

    const prepared = prepareRaceWeekend(world, start.season, rng);

    expect(simulateQualifying).toHaveBeenCalledExactlyOnceWith({
      seed: raceSeed.value,
      balance: world.balance,
      entries: start.season.entries,
      form: start.season.form,
      ratings: start.season.ratings,
    });
    expect(simulateRace).not.toHaveBeenCalled();
    expect(prepared).toEqual({
      weekend: {
        seed: raceSeed.value,
        circuit: byId(world.circuits, start.season.calendar[0] ?? ''),
        grid: [...start.season.entries].reverse(),
        qualifyingFailures: start.season.entries.slice(0, 1),
      },
      rng: raceSeed.rng,
    });
  });

  it("gives the world's own circuit, and the same weekend for the same season and numbers", () => {
    const first = prepareRaceWeekend(world, start.season, start.rng);
    const again = prepareRaceWeekend(world, start.season, start.rng);

    expect(first.weekend.circuit).toBe(
      world.circuits.find((c) => c.id === start.season.calendar[0]),
    );
    expect(again).toEqual(first);
  });

  it('refuses once the season is complete, or a circuit the world does not have', () => {
    const done = { ...start.season, calendar: [] };
    const elsewhere = { ...start.season, calendar: ['nowhere'] };

    expect(() => prepareRaceWeekend(world, done, start.rng)).toThrow(RangeError);
    expect(() => prepareRaceWeekend(world, elsewhere, start.rng)).toThrow(RangeError);
    expect(simulateQualifying).not.toHaveBeenCalled();
  });
});

describe('drawRaceSeed', () => {
  it("is one draw of the career's random numbers, as an unsigned 32-bit integer", () => {
    const rng = createRng(7);
    const draw = nextUint32(rng);

    expect(drawRaceSeed(rng)).toEqual({ seed: draw.value, rng: draw.rng });
  });
});

describe('simulateSeason', () => {
  it('creates the season, then races every circuit in calendar order', () => {
    const created = createSeason(world, 2026, createRng(1));

    const { season, rng } = simulateSeason(world, 2026, createRng(1));

    expect(isSeasonComplete(season)).toBe(true);
    expect(season.form).toEqual(created.season.form);
    expect(vi.mocked(simulateRace).mock.calls.map(([input]) => input.circuit.id)).toEqual(
      world.circuits.map((c) => c.id),
    );
    expect(season.results.map((r) => r.circuitId)).toEqual(season.calendar);
    /* Each race weekend moves the PRNG on by its one race-seed draw. */
    let expected = created.rng;
    for (let round = 0; round < world.circuits.length; round++) expected = nextUint32(expected).rng;
    expect(rng).toEqual(expected);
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
      entries: driverIds.map((driverId) => ({ driverId, teamId: 'alpha' })),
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

describe('isSeasonComplete', () => {
  it('is true once every circuit of the calendar has a result', () => {
    const { season } = createSeason(world, 2026, createRng(1));
    const result = { circuitId: 'north', grid: [], classified: [], retired: [] };

    expect(isSeasonComplete(season)).toBe(false);
    expect(isSeasonComplete({ ...season, results: [result, result] })).toBe(false);
    expect(isSeasonComplete({ ...season, results: [result, result, result] })).toBe(true);
  });
});
