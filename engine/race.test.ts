import { describe, expect, it } from 'vitest';
import { seasonSchema, type Season } from './domain';
import { simulateRace, type RaceInput } from './race';
import { createRng } from './rng';
import { createSeason } from './season';
import { loadSeedWorld } from './seed';
import type { World } from './world';

const world = loadSeedWorld();
const noForm: Season['form'] = { drivers: {}, teams: {} };

/** A race on `from`'s grid, with the ratings a season of that world would record. */
const input = (overrides: Partial<RaceInput> = {}, from: World = world): RaceInput => ({
  balance: from.balance,
  entries: from.entries,
  form: noForm,
  ratings: createSeason(from, 2026, createRng(1)).season.ratings,
  circuitId: 'monza',
  rng: createRng(42),
  ...overrides,
});

/** The seed world with no randomness: no noise and, by default, no retirements. */
const certain = (reliability = 1): World => ({
  ...world,
  teams: world.teams.map((team) => ({ ...team, reliability })),
  balance: { ...world.balance, raceNoise: 0 },
});

describe('simulateRace', () => {
  it('is deterministic and advances the PRNG', () => {
    const first = simulateRace(input());
    expect(simulateRace(input())).toEqual(first);
    expect(simulateRace(input({ rng: first.rng })).result).not.toEqual(first.result);
  });

  it('produces a result that is valid for a season', () => {
    const season = {
      year: 2026,
      calendar: ['monza'],
      entries: world.entries,
      form: noForm,
      ratings: input().ratings,
      results: [simulateRace(input()).result],
    };
    expect(seasonSchema.safeParse(season).success).toBe(true);
  });

  // Fixed ratings, so retuning the seed data cannot break this test.
  it.each([
    [0.7, 'average'],
    [0.3, 'star'],
  ])('with a car weight of %s, ranks the %s driver first', (car, winner) => {
    const duel: World = {
      ...world,
      teams: [
        { id: 'fast-car', name: 'Fast car', carRating: 90, reliability: 1 },
        { id: 'slow-car', name: 'Slow car', carRating: 70, reliability: 1 },
      ],
      drivers: [
        { id: 'average', name: 'Average', birthYear: 2000, racePace: 60, qualifyingPace: 60 },
        { id: 'star', name: 'Star', birthYear: 2000, racePace: 90, qualifyingPace: 90 },
      ],
      entries: [
        { driverId: 'average', teamId: 'fast-car' },
        { driverId: 'star', teamId: 'slow-car' },
      ],
      balance: { ...world.balance, weights: { car, driver: 1 - car }, raceNoise: 0, seasonForm: 0 },
    };

    const { result } = simulateRace(input({}, duel));

    expect(result.classified[0]?.driverId).toBe(winner);
  });

  it('applies season form', () => {
    const form = { drivers: {}, teams: { cadillac: 100 } };
    const { result } = simulateRace(input({ form }, certain()));
    expect(result.classified[0]?.teamId).toBe('cadillac');
  });

  it('retires cars according to reliability, without shifting the PRNG', () => {
    const none = simulateRace(input({}, certain(0)));
    expect(none.result.classified).toEqual([]);
    expect(none.result.retired).toHaveLength(world.entries.length);
    expect(none.rng).toEqual(simulateRace(input({}, certain(1))).rng);
  });

  it('rejects a driver without ratings', () => {
    const entries = [{ driverId: 'nobody', teamId: 'ferrari' }];
    expect(() => simulateRace(input({ entries }))).toThrow(RangeError);
  });

  it('uses the ratings it is given, not those of a world', () => {
    const ratings = input().ratings;
    const flipped = {
      ...ratings,
      cars: { ...ratings.cars, cadillac: { carRating: 100, reliability: 1 } },
    };
    const { result } = simulateRace(
      input({ ratings: flipped, balance: { ...world.balance, raceNoise: 0 } }),
    );

    expect(result.classified[0]?.teamId).toBe('cadillac');
  });
});
