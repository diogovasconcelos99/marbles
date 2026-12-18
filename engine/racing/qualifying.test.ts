import { describe, expect, it, vi } from 'vitest';
import { createSeason, type Season } from '../season';
import { createRng, nextFloat, nextGaussian } from '../shared';
import { fakeWorld } from '../testing/fakeWorld';
import type { World } from '../world';
import { simulateQualifying, type QualifyingInput } from './qualifying';
import { type Entry } from './schema';
import { QUALIFYING_DRAWS_PER_CAR } from './weekendDraws';

/* The real draws, counted, so a test can see how many qualifying takes. */
vi.mock('../shared', async (importOriginal) => {
  const shared = await importOriginal<typeof import('../shared')>();
  return {
    ...shared,
    nextFloat: vi.fn(shared.nextFloat),
    nextGaussian: vi.fn(shared.nextGaussian),
  };
});

const world = fakeWorld;
const noForm: Season['form'] = { drivers: {} };

/** The entries and ratings a season of `from` would record. */
const seasonOf = (from: World) => createSeason(from, 2026, createRng(1)).season;

/** Qualifying on `from`'s grid, with the ratings a season of that world would record. */
const session = (
  overrides: Partial<QualifyingInput> = {},
  from: World = world,
): QualifyingInput => ({
  seed: 42,
  balance: from.balance,
  entries: seasonOf(from).entries,
  form: noForm,
  ratings: seasonOf(from).ratings,
  ...overrides,
});

/** The fake world with no randomness: no noise and, by default, no failures. */
const certain = (reliability = 1, balance: Partial<World['balance']> = {}): World => ({
  ...world,
  teams: world.teams.map((team) => ({ ...team, reliability })),
  balance: { ...world.balance, qualifyingNoise: 0, ...balance },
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
    ...balance,
  },
});

describe('simulateQualifying', () => {
  it('is the same for the same seed, differs for another, and puts every entry on the grid once', () => {
    const first = simulateQualifying(session());

    expect(simulateQualifying(session())).toEqual(first);
    expect(simulateQualifying(session({ seed: 43 })).grid).not.toEqual(first.grid);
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

  it('takes its share of draws for every car from the start of the race seed, failing or not', () => {
    for (const reliability of [0, 1]) {
      const input = session({}, certain(reliability, { qualifyingFailureShare: 1 }));
      vi.clearAllMocks();
      simulateQualifying(input);

      /* A Gaussian draw is twelve uniform draws. */
      const draws =
        vi.mocked(nextGaussian).mock.calls.length * 12 + vi.mocked(nextFloat).mock.calls.length;
      expect(draws).toBe(world.entries.length * QUALIFYING_DRAWS_PER_CAR);
      expect(vi.mocked(nextGaussian).mock.calls[0]?.[0]).toEqual(createRng(42));
    }
  });
});
