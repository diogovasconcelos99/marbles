import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Driver } from '../driver';
import { ageDrivers, retireDrivers } from '../driver';
import { bestCarOffer, runMarket, SIT_OUT, type Market, type PlayerMarket } from '../market';
import {
  aiStrategies,
  strategyOptions,
  strategyProblems,
  type RaceResult,
  type Strategy,
  type StrategyOption,
} from '../racing';
import type { RaceWeekend, Season } from '../season';
import { createSeason, lastSeasonsRaced, prepareRaceWeekend, runNextRace } from '../season';
import type { Rng } from '../shared';
import { developCars } from '../team';
import { fakeWorld } from '../testing/fakeWorld';
import type { World } from '../world';
import type { Career } from './career';
import {
  advanceRace,
  advanceToSeasonEnd,
  createGameState,
  deserializeGameState,
  retirePlayer,
  runOffSeason,
  SCHEMA_VERSION,
  serializeGameState,
  simulateSeasons,
  startCareer,
  startNextSeason,
  upcomingPlayerMarket,
  upcomingRaceWeekend,
  type GameState,
} from './gameState';

/*
 * Every module the game state drives is mocked: these tests cover how it chains them (what each
 * step is given, how the PRNG is threaded, what is filed where), not what a race, a winter or a
 * market does. Each module has its own tests, and tests/career.test.ts plays whole careers through
 * the real ones. The season's lookups stay real, as they only read the data.
 */
vi.mock('../driver/ageing');
vi.mock('../team/development');
vi.mock('../driver/retirement');
vi.mock('../market/market', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../market/market')>()),
  runMarket: vi.fn(),
}));
vi.mock('../season/season', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../season/season')>()),
  createSeason: vi.fn(),
  prepareRaceWeekend: vi.fn(),
  runNextRace: vi.fn(),
  lastSeasonsRaced: vi.fn(),
}));

vi.mock('../racing/strategyOptions');
vi.mock('../racing/raceState', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../racing/raceState')>()),
  strategyProblems: vi.fn(),
}));

const world = fakeWorld;
const rngAt = (state: number): Rng => ({ state });
/** A distinct world for each step, so a test can tell which one was handed on. */
const stepWorld = (label: string): World => ({
  ...world,
  circuits: [
    { id: label, name: label, country: label, laps: 1, pitLossInSeconds: 1, tyreStress: 1 },
  ],
});

const result: RaceResult = { circuitId: 'north', grid: [], classified: [], retired: [] };
/** A season of the fake world's grid, with `raced` of its three races run. */
const seasonOf = (year: number, raced = 0): Season => ({
  year,
  calendar: world.circuits.map((c) => c.id),
  entries: world.entries.map(({ driverId, teamId }) => ({ driverId, teamId })),
  form: { drivers: {} },
  ratings: {
    cars: Object.fromEntries(
      world.teams.map((t) => [t.id, { carRating: t.carRating, reliability: t.reliability }]),
    ),
    race: Object.fromEntries(world.drivers.map((d) => [d.id, d.racePace])),
    qualifying: Object.fromEntries(world.drivers.map((d) => [d.id, d.qualifyingPace])),
  },
  /* Placeholder results: only how many there are matters to the game state. */
  results: Array.from({ length: raced }, () => result),
});
const PLAYER = 'ana-alves';
const playerPlan: Strategy = {
  startingCompound: 'soft',
  stops: [
    { lap: 20, compound: 'medium' },
    { lap: 40, compound: 'hard' },
  ],
};
const stateWith = (career: Career | null, rng = rngAt(1)): GameState => ({
  schemaVersion: SCHEMA_VERSION,
  seed: 1,
  rng,
  career,
});
const careerIn = (
  season: Season,
  history: readonly Season[] = [],
  careerWorld = world,
): Career => ({
  playerDriverId: PLAYER,
  world: careerWorld,
  season,
  history,
});

beforeEach(() => {
  vi.mocked(createSeason).mockImplementation((_world, year, rng) => ({
    season: seasonOf(year),
    rng: rngAt(rng.state + 1000),
  }));
  /* Each race adds a result and moves the PRNG on by one. */
  vi.mocked(runNextRace).mockImplementation((_world, season, rng) => ({
    season: { ...season, results: [...season.results, result] },
    rng: rngAt(rng.state + 1),
  }));
  vi.mocked(lastSeasonsRaced).mockReturnValue(new Map([[PLAYER, 2026]]));
});

describe('createGameState', () => {
  it('starts without a career, with the PRNG at the seed', () => {
    expect(createGameState(7)).toEqual({
      schemaVersion: SCHEMA_VERSION,
      seed: 7,
      rng: rngAt(7),
      career: null,
    });
  });
});

describe('startCareer', () => {
  it('creates the first season from the world, with the PRNG it is given', () => {
    const state = stateWith(null, rngAt(5));

    const started = startCareer(world, state, PLAYER, 2026);

    expect(createSeason).toHaveBeenCalledExactlyOnceWith(world, 2026, rngAt(5));
    expect(started).toEqual({
      ...state,
      rng: rngAt(1005),
      career: { playerDriverId: PLAYER, world, season: seasonOf(2026), history: [] },
    });
  });

  it('refuses a driver who is not on the grid', () => {
    expect(() => startCareer(world, stateWith(null), 'nobody', 2026)).toThrow(RangeError);
    expect(createSeason).not.toHaveBeenCalled();
  });
});

describe('advanceRace', () => {
  it('runs the next race of the current season and keeps its PRNG', () => {
    const season = seasonOf(2026, 1);
    const state = stateWith(careerIn(season), rngAt(40));

    const next = advanceRace(state);

    expect(runNextRace).toHaveBeenCalledExactlyOnceWith(world, season, rngAt(40), undefined);
    expect(next.career?.season.results).toHaveLength(2);
    expect(next.rng).toEqual(rngAt(41));
  });

  it("races the player's plan for their car, checked against the next circuit's pit rules", () => {
    const season = seasonOf(2026, 1);
    vi.mocked(strategyProblems).mockReturnValue([]);

    const next = advanceRace(stateWith(careerIn(season), rngAt(40)), playerPlan);

    expect(strategyProblems).toHaveBeenCalledExactlyOnceWith(
      playerPlan,
      world.circuits[1],
      world.balance.pitRules,
    );
    expect(runNextRace).toHaveBeenCalledExactlyOnceWith(world, season, rngAt(40), {
      driverId: PLAYER,
      strategy: playerPlan,
    });
    expect(next.rng).toEqual(rngAt(41));
  });

  it('refuses a plan that breaks the pit rules, or when the player is not racing, running nothing', () => {
    vi.mocked(strategyProblems).mockReturnValue(['It uses 1 dry compound(s)']);
    const seatless = { ...seasonOf(2026), entries: seasonOf(2026).entries.slice(1) };

    expect(() => advanceRace(stateWith(careerIn(seasonOf(2026))), playerPlan)).toThrow(RangeError);
    vi.mocked(strategyProblems).mockReturnValue([]);
    expect(() => advanceRace(stateWith(careerIn(seatless)), playerPlan)).toThrow(RangeError);
    expect(runNextRace).not.toHaveBeenCalled();
  });

  it('refuses without a career', () => {
    expect(() => advanceRace(stateWith(null))).toThrow(RangeError);
  });
});

describe('upcomingRaceWeekend', () => {
  const [north] = world.circuits;
  if (!north) throw new Error('The fake world has no circuits');
  const grid = [...world.entries].reverse().map(({ driverId, teamId }) => ({ driverId, teamId }));
  const weekend: RaceWeekend = { seed: 99, circuit: north, grid, qualifyingFailures: [] };
  const options: StrategyOption[] = [{ strategy: playerPlan, timeBehindFastestInSeconds: 0 }];
  const teamPlan: Strategy = { startingCompound: 'medium', stops: [{ lap: 30, compound: 'hard' }] };

  beforeEach(() => {
    vi.mocked(prepareRaceWeekend).mockReturnValue({ weekend, rng: rngAt(41) });
    vi.mocked(aiStrategies).mockReturnValue({ [PLAYER]: teamPlan });
    vi.mocked(strategyOptions).mockReturnValue(options);
  });

  it("works out the next weekend's grid, the player's slot, their car's own plan and the options", () => {
    const season = seasonOf(2026, 1);
    const state = stateWith(careerIn(season), rngAt(40));

    expect(upcomingRaceWeekend(state)).toEqual({
      round: 2,
      weekend,
      playerGridSlot: grid.findIndex((entry) => entry.driverId === PLAYER),
      teamStrategy: teamPlan,
      options,
    });
    expect(prepareRaceWeekend).toHaveBeenCalledExactlyOnceWith(world, season, rngAt(40));
    expect(aiStrategies).toHaveBeenCalledExactlyOnceWith({ ...weekend, balance: world.balance });
    expect(strategyOptions).toHaveBeenCalledExactlyOnceWith(north, world.balance);
  });

  it('is undefined when the player is not racing or the season is complete', () => {
    const seatless = { ...seasonOf(2026), entries: seasonOf(2026).entries.slice(1) };

    expect(upcomingRaceWeekend(stateWith(careerIn(seatless)))).toBeUndefined();
    expect(upcomingRaceWeekend(stateWith(careerIn(seasonOf(2026, 3))))).toBeUndefined();
    expect(prepareRaceWeekend).not.toHaveBeenCalled();
  });
});

describe('advanceToSeasonEnd', () => {
  it('runs every remaining race, one after the other', () => {
    const next = advanceToSeasonEnd(stateWith(careerIn(seasonOf(2026, 1)), rngAt(40)));

    expect(runNextRace).toHaveBeenCalledTimes(2);
    expect(next.career?.season.results).toHaveLength(3);
    expect(next.rng).toEqual(rngAt(42));
  });

  it('refuses without a career or once the season is complete', () => {
    expect(() => advanceToSeasonEnd(stateWith(null))).toThrow(RangeError);
    expect(() => advanceToSeasonEnd(stateWith(careerIn(seasonOf(2026, 3))))).toThrow(RangeError);
    expect(runNextRace).not.toHaveBeenCalled();
  });
});

describe('retirePlayer', () => {
  const finished = stateWith(careerIn(seasonOf(2026, 3)));

  it('retires the player by choice and voids their contract, changing nothing else', () => {
    const retired = retirePlayer(finished);
    const before = finished.career;
    const after = retired.career;
    if (!before || !after) throw new Error('Expected a career');

    expect(after.world.drivers.find((d) => d.id === PLAYER)).toMatchObject({
      retiredAfter: 2026,
      retirementReason: 'voluntary',
    });
    expect(after.world.entries.find((s) => s.driverId === PLAYER)?.contractUntil).toBe(2026);
    const others = (career: Career) => ({
      drivers: career.world.drivers.filter((d) => d.id !== PLAYER),
      entries: career.world.entries.filter((s) => s.driverId !== PLAYER),
    });
    expect(others(after)).toEqual(others(before));
    expect({ ...retired, career: null }).toEqual({ ...finished, career: null });
  });

  it('refuses mid-season, without a career, and once the player has retired', () => {
    expect(() => retirePlayer(stateWith(careerIn(seasonOf(2026, 2))))).toThrow(RangeError);
    expect(() => retirePlayer(stateWith(null))).toThrow(RangeError);
    expect(() => retirePlayer(retirePlayer(finished))).toThrow(RangeError);
  });
});

describe('runOffSeason', () => {
  const finishedSeason = seasonOf(2027, 3);
  const pastSeason = seasonOf(2026, 3);
  const state = stateWith(careerIn(finishedSeason, [pastSeason]), rngAt(10));

  const developed = stepWorld('developed');
  const retired = stepWorld('retired');
  const aged = stepWorld('aged');
  const marketWorld = stepWorld('market');
  const newDriver: Driver = { ...world.drivers[0], id: 'rookie' } as Driver;
  const playerMarket: PlayerMarket = { offers: [], lastChance: false };
  const market: Market = {
    world: marketWorld,
    signings: [{ driverId: 'rookie', teamId: 'alpha', contractUntil: 2029 }],
    rookieIds: [newDriver.id],
    retiredDriverIds: ['seatless'],
    removedProspectIds: ['gone'],
    freeAgentIds: ['free'],
    playerMarket,
    rng: rngAt(13),
  };

  beforeEach(() => {
    vi.mocked(developCars).mockReturnValue({ world: developed, rng: rngAt(11) });
    vi.mocked(retireDrivers).mockReturnValue({
      world: retired,
      retiredDriverIds: ['old'],
      rng: rngAt(12),
    });
    vi.mocked(ageDrivers).mockReturnValue(aged);
    vi.mocked(runMarket).mockReturnValue(market);
  });

  it('develops the cars, retires, ages and runs the market, in that order, threading the PRNG', () => {
    const choose = vi.fn(() => SIT_OUT);

    runOffSeason(state, choose);

    expect(lastSeasonsRaced).toHaveBeenCalledExactlyOnceWith([pastSeason, finishedSeason]);
    expect(developCars).toHaveBeenCalledExactlyOnceWith(world, 2028, rngAt(10));
    expect(retireDrivers).toHaveBeenCalledExactlyOnceWith(developed, finishedSeason, rngAt(11));
    expect(ageDrivers).toHaveBeenCalledExactlyOnceWith(retired, 2028);
    expect(runMarket).toHaveBeenCalledExactlyOnceWith(
      aged,
      2028,
      { lastSeasonRaced: new Map([[PLAYER, 2026]]), careerStartYear: 2026 },
      rngAt(12),
      { driverId: PLAYER, choose },
    );
    expect(createSeason).toHaveBeenCalledExactlyOnceWith(marketWorld, 2028, rngAt(13));
    const order = [developCars, retireDrivers, ageDrivers, runMarket, createSeason].map(
      (step) => vi.mocked(step).mock.invocationCallOrder[0] ?? 0,
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("files the finished season under history and starts the new one in the market's world", () => {
    const { state: next } = runOffSeason(state);

    expect(next).toEqual({
      ...state,
      rng: rngAt(1013),
      career: {
        playerDriverId: PLAYER,
        world: marketWorld,
        season: seasonOf(2028),
        history: [pastSeason, finishedSeason],
      },
    });
  });

  it('reports what the winter did', () => {
    expect(runOffSeason(state).offSeason).toEqual({
      year: 2028,
      retiredDriverIds: ['old'],
      seatlessRetiredDriverIds: ['seatless'],
      removedProspectIds: ['gone'],
      signings: market.signings,
      rookieIds: ['rookie'],
      freeAgentIds: ['free'],
      playerMarket,
    });
  });

  it('lets the player sign the offer from the best car by default', () => {
    runOffSeason(state);

    expect(vi.mocked(runMarket).mock.calls[0]?.[4]?.choose).toBe(bestCarOffer);
  });

  it('refuses without a career or before the season is complete, running nothing', () => {
    expect(() => runOffSeason(stateWith(null))).toThrow(RangeError);
    expect(() => runOffSeason(stateWith(careerIn(seasonOf(2027, 2))))).toThrow(RangeError);
    expect(developCars).not.toHaveBeenCalled();
  });

  describe('startNextSeason', () => {
    it('is the winter without its report, with the choice passed on', () => {
      const choose = vi.fn(() => SIT_OUT);

      expect(startNextSeason(state, choose)).toEqual(runOffSeason(state, choose).state);
      expect(vi.mocked(runMarket).mock.calls[0]?.[4]?.choose).toBe(choose);
    });
  });

  describe('upcomingPlayerMarket', () => {
    it("gives the market's offers to the player, choosing nothing", () => {
      expect(upcomingPlayerMarket(state)).toBe(playerMarket);
      expect(vi.mocked(runMarket).mock.calls[0]?.[4]?.choose([])).toBe(SIT_OUT);
    });

    it('is undefined when the player is not on the market', () => {
      vi.mocked(runMarket).mockReturnValue({ ...market, playerMarket: undefined });

      expect(upcomingPlayerMarket(state)).toBeUndefined();
    });
  });
});

describe('simulateSeasons', () => {
  beforeEach(() => {
    vi.mocked(developCars).mockImplementation((w, _year, rng) => ({ world: w, rng }));
    vi.mocked(retireDrivers).mockImplementation((w, _season, rng) => ({
      world: w,
      retiredDriverIds: [],
      rng,
    }));
    vi.mocked(ageDrivers).mockImplementation((w) => w);
    vi.mocked(runMarket).mockImplementation((w, _year, _history, rng) => ({
      world: w,
      signings: [],
      rookieIds: [],
      retiredDriverIds: [],
      removedProspectIds: [],
      freeAgentIds: [],
      playerMarket: undefined,
      rng,
    }));
  });

  it('counts an unfinished season as the first, ending on a finished season', () => {
    const next = simulateSeasons(stateWith(careerIn(seasonOf(2026, 1))), 1);

    expect(next.career?.season).toMatchObject({ year: 2026 });
    expect(next.career?.season.results).toHaveLength(3);
    expect(developCars).not.toHaveBeenCalled();
  });

  it('rolls over from a finished season before playing the next', () => {
    const next = simulateSeasons(stateWith(careerIn(seasonOf(2026, 3))), 2);

    expect(next.career?.history.map((s) => s.year)).toEqual([2026, 2027]);
    expect(next.career?.season).toMatchObject({ year: 2028 });
    expect(next.career?.season.results).toHaveLength(3);
    expect(developCars).toHaveBeenCalledTimes(2);
  });

  it('refuses a count that is not a positive whole number, or no career', () => {
    const state = stateWith(careerIn(seasonOf(2026)));

    expect(() => simulateSeasons(state, 0)).toThrow(RangeError);
    expect(() => simulateSeasons(state, 1.5)).toThrow(RangeError);
    expect(() => simulateSeasons(stateWith(null), 1)).toThrow(RangeError);
  });
});

describe('saves', () => {
  it('survives a round trip, the PRNG position included', () => {
    const state = stateWith(careerIn(seasonOf(2026)), rngAt(123));

    expect(deserializeGameState(serializeGameState(state))).toEqual(state);
  });

  it('rejects malformed JSON and another schema version', () => {
    expect(() => deserializeGameState('{')).toThrow(SyntaxError);
    expect(() =>
      deserializeGameState(JSON.stringify({ ...stateWith(null), schemaVersion: 99 })),
    ).toThrow();
  });
});
