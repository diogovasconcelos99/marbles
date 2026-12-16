import { describe, expect, it } from 'vitest';
import { createSeason, seasonSchema, type Season } from '../season';
import { createRng } from '../shared';
import { fakeWorld } from '../testing/fakeWorld';
import type { World } from '../world';
import {
  carAndDriverPace,
  finishingOrder,
  simulateQualifying,
  simulateRace,
  type RaceInput,
  type SessionInput,
} from './race';
import { type Entry } from './schema';

const world = fakeWorld;
const noForm: Season['form'] = { drivers: {} };

/** The entries and ratings a season of `from` would record. */
const seasonOf = (from: World) => createSeason(from, 2026, createRng(1)).season;
const seasonEntries = seasonOf(world).entries;

/** A session on `from`'s grid, with the ratings a season of that world would record. */
const session = (overrides: Partial<SessionInput> = {}, from: World = world): SessionInput => ({
  balance: from.balance,
  entries: seasonOf(from).entries,
  form: noForm,
  ratings: seasonOf(from).ratings,
  rng: createRng(42),
  ...overrides,
});

/** A race starting in entry order unless a grid is given. */
const race = (overrides: Partial<RaceInput> = {}, from: World = world): RaceInput => ({
  ...session(overrides, from),
  circuitId: 'monza',
  grid: seasonOf(from).entries,
  qualifyingFailures: [],
  ...overrides,
});

/** The fake world with no randomness: no noise and, by default, no failures. */
const certain = (reliability = 1, balance: Partial<World['balance']> = {}): World => ({
  ...world,
  teams: world.teams.map((team) => ({ ...team, reliability })),
  balance: { ...world.balance, raceNoise: 0, qualifyingNoise: 0, ...balance },
});

const ids = (entries: readonly Entry[]) => entries.map((entry) => entry.driverId);

/*
 * Two cars with fixed ratings, so retuning the seed data cannot break these tests. The star is
 * quicker over a race, the average driver over one lap.
 */
const duelWorld = (balance: Partial<World['balance']> = {}): World => ({
  ...world,
  teams: [
    { id: 'fast-car', name: 'Fast car', carRating: 90, reliability: 1 },
    { id: 'slow-car', name: 'Slow car', carRating: 70, reliability: 1 },
  ],
  drivers: [
    {
      id: 'average',
      name: 'Average',
      nationality: 'United Kingdom',
      birthYear: 2000,
      debutYear: 2020,
      racePace: 60,
      qualifyingPace: 95,
    },
    {
      id: 'star',
      name: 'Star',
      nationality: 'United Kingdom',
      birthYear: 2000,
      debutYear: 2020,
      racePace: 90,
      qualifyingPace: 60,
    },
  ],
  entries: [
    { driverId: 'average', teamId: 'fast-car', contractUntil: 2026 },
    { driverId: 'star', teamId: 'slow-car', contractUntil: 2026 },
  ],
  balance: {
    ...world.balance,
    raceNoise: 0,
    qualifyingNoise: 0,
    seasonForm: 0,
    overtakingMargin: 0,
    ...balance,
  },
});

describe('carAndDriverPace', () => {
  const duel = duelWorld();
  const { ratings } = createSeason(duel, 2026, createRng(1)).season;
  const [average] = duel.entries;
  if (!average) throw new Error('No entries');

  it("uses the driver's pace for the session", () => {
    const { car, driver } = duel.balance.weights;
    const inputs = { form: noForm, ratings };

    expect(carAndDriverPace(duel.balance.weights, inputs, average, 'race')).toBeCloseTo(
      car * 90 + driver * 60,
    );
    expect(carAndDriverPace(duel.balance.weights, inputs, average, 'qualifying')).toBeCloseTo(
      car * 90 + driver * 95,
    );
  });

  it("adds the driver's season form to the driver's pace only", () => {
    const form = { drivers: { average: 2 } };
    const { car, driver } = duel.balance.weights;

    expect(carAndDriverPace(duel.balance.weights, { form, ratings }, average, 'race')).toBeCloseTo(
      car * 90 + driver * 62,
    );
  });

  it('refuses a car or driver without ratings instead of guessing', () => {
    const inputs = { form: noForm, ratings };
    const { weights } = duel.balance;

    expect(() =>
      carAndDriverPace(weights, inputs, { ...average, teamId: 'nobody' }, 'race'),
    ).toThrow(RangeError);
    expect(() =>
      carAndDriverPace(weights, inputs, { ...average, driverId: 'nobody' }, 'race'),
    ).toThrow(RangeError);
  });
});

describe('simulateQualifying', () => {
  it('is deterministic, advances the PRNG and puts every entry on the grid once', () => {
    const first = simulateQualifying(session());

    expect(simulateQualifying(session())).toEqual(first);
    expect(simulateQualifying(session({ rng: first.rng })).grid).not.toEqual(first.grid);
    expect(ids(first.grid).sort()).toEqual(ids(world.entries).sort());
  });

  it('puts the fastest over one lap on pole, by qualifying pace', () => {
    const duel = duelWorld({ weights: { car: 0.3, driver: 0.7 } });
    const { grid } = simulateQualifying(session({}, duel));

    expect(ids(grid)).toEqual(['average', 'star']);
  });

  it('sends cars without a time to the back, in the order of their pace', () => {
    const allFail = certain(0, { qualifyingFailureShare: 1 });
    const noFailures = certain(1);

    expect(simulateQualifying(session({}, allFail)).grid).toEqual(
      simulateQualifying(session({}, noFailures)).grid,
    );
  });

  it('reports the cars without a time, which are the back of the grid', () => {
    const allFail = simulateQualifying(session({}, certain(0, { qualifyingFailureShare: 1 })));
    const noFailures = simulateQualifying(session({}, certain(1)));

    expect(allFail.failures).toEqual(allFail.grid);
    expect(noFailures.failures).toEqual([]);
  });

  it('scales the failure chance by qualifyingFailureShare', () => {
    const neverFails = certain(0, { qualifyingFailureShare: 0 });
    const { grid, failures } = simulateQualifying(session({}, neverFails));

    expect(grid).toEqual(simulateQualifying(session({}, certain(1))).grid);
    expect(failures).toEqual([]);
  });

  it('draws the same randomness whether cars fail or not', () => {
    const allFail = simulateQualifying(session({}, certain(0, { qualifyingFailureShare: 1 })));
    expect(allFail.rng).toEqual(simulateQualifying(session({}, certain(1))).rng);
  });
});

describe('finishingOrder', () => {
  const car = (driverId: string, pace: number) => ({ entry: { driverId, teamId: 't' }, pace });
  const finish = (cars: ReturnType<typeof car>[], margin: number) =>
    ids(finishingOrder(cars, margin));

  it('lets a car pass only when it is faster by more than the margin', () => {
    const grid = [car('a', 85), car('b', 86.2), car('c', 88.9)];

    expect(finish(grid, 1.5)).toEqual(['c', 'a', 'b']);
  });

  it('keeps the starting order when nobody is faster by more than the margin', () => {
    const grid = [car('a', 80), car('b', 81), car('c', 82)];

    expect(finish(grid, 1)).toEqual(['a', 'b', 'c']);
  });

  it('finishes in pace order with no margin', () => {
    const grid = [car('a', 80), car('b', 90), car('c', 85)];

    expect(finish(grid, 0)).toEqual(['b', 'c', 'a']);
  });
});

describe('simulateRace', () => {
  it('is deterministic and advances the PRNG', () => {
    const first = simulateRace(race());
    expect(simulateRace(race())).toEqual(first);
    expect(simulateRace(race({ rng: first.rng })).result).not.toEqual(first.result);
  });

  it('produces a result that is valid for a season, keeping the grid', () => {
    const grid = [...seasonEntries].reverse();
    const { result } = simulateRace(race({ grid }));
    const season = {
      year: 2026,
      calendar: ['monza'],
      entries: seasonEntries,
      form: noForm,
      ratings: race().ratings,
      results: [result],
    };

    expect(result.grid).toEqual(grid);
    expect(seasonSchema.safeParse(season).success).toBe(true);
  });

  it('records the qualifying failures it is given, in a result valid for a season', () => {
    const grid = [...seasonEntries].reverse();
    const qualifyingFailures = grid.slice(-2);
    const { result } = simulateRace(race({ grid, qualifyingFailures }));
    const season = {
      year: 2026,
      calendar: ['monza'],
      entries: seasonEntries,
      form: noForm,
      ratings: race().ratings,
      results: [result],
    };

    expect(result.qualifyingFailures).toEqual(qualifyingFailures);
    expect(seasonSchema.safeParse(season).success).toBe(true);
  });

  it('starts in grid order and keeps it when no car can pass', () => {
    const grid = [...seasonEntries].reverse();
    const { result } = simulateRace(race({ grid }, certain(1, { overtakingMargin: 1000 })));

    expect(result.classified).toEqual(grid);
  });

  // Fixed ratings, so retuning the seed data cannot break this test.
  it.each([
    [0.7, 'average'],
    [0.3, 'star'],
  ])('with a car weight of %s and no margin, ranks the %s driver first', (car, winner) => {
    const duel = duelWorld({ weights: { car, driver: 1 - car } });
    const { result } = simulateRace(race({ grid: [...seasonOf(duel).entries].reverse() }, duel));

    expect(result.classified[0]?.driverId).toBe(winner);
  });

  it('applies season form', () => {
    const last = seasonEntries.at(-1);
    if (last === undefined) throw new Error('The fake world has no entries');
    const form = { drivers: { [last.driverId]: 1000 } };
    const { result } = simulateRace(race({ form }, certain()));
    expect(result.classified[0]?.driverId).toBe(last.driverId);
  });

  it('retires cars according to reliability, without shifting the PRNG', () => {
    const none = simulateRace(race({}, certain(0)));
    expect(none.result.classified).toEqual([]);
    expect(none.result.retired).toHaveLength(world.entries.length);
    expect(none.rng).toEqual(simulateRace(race({}, certain(1))).rng);
  });

  it('rejects a driver without ratings', () => {
    const entries = [{ driverId: 'nobody', teamId: 'alpha' }];
    expect(() => simulateRace(race({ entries, grid: entries }))).toThrow(RangeError);
  });

  it('rejects a grid that does not hold every entry once', () => {
    expect(() => simulateRace(race({ grid: seasonEntries.slice(1) }))).toThrow(RangeError);
  });

  it('uses the ratings it is given, not those of a world', () => {
    const ratings = race().ratings;
    const flipped = {
      ...ratings,
      cars: { ...ratings.cars, delta: { carRating: 100, reliability: 1 } },
    };
    const { result } = simulateRace(
      race({ ratings: flipped, balance: { ...world.balance, raceNoise: 0 } }),
    );

    expect(result.classified[0]?.teamId).toBe('delta');
  });
});
