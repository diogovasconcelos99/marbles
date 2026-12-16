import { describe, expect, it } from 'vitest';
import { seasonSchema, type Season } from './schema';

const alice = { driverId: 'alice', teamId: 'red' };
const bruno = { driverId: 'bruno', teamId: 'blue' };

const season: Season = {
  year: 2026,
  calendar: ['north-ring', 'south-park'],
  entries: [alice, bruno],
  form: { drivers: { alice: 1.5, bruno: -2 }, teams: { red: 0, blue: 3 } },
  ratings: {
    cars: { red: { carRating: 90, reliability: 0.9 }, blue: { carRating: 80, reliability: 0.95 } },
    race: { alice: 88, bruno: 84 },
    qualifying: { alice: 90, bruno: 83 },
  },
  results: [
    { circuitId: 'north-ring', grid: [alice, bruno], classified: [bruno], retired: [alice] },
  ],
};

const result = (
  classified: Season['entries'],
  retired: Season['entries'] = [],
  grid: Season['entries'] = [alice, bruno],
) => ({
  circuitId: 'north-ring',
  grid,
  classified,
  retired,
});

describe('season schema', () => {
  it('rejects a season with an entry missing its ratings', () => {
    const missing = { ...season, ratings: { ...season.ratings, race: { alice: 88 } } };

    expect(seasonSchema.safeParse(missing).error?.issues[0]?.message).toBe(
      'Every entry needs ratings',
    );
  });

  it('rejects a season with an entry missing its qualifying rating', () => {
    const missing = { ...season, ratings: { ...season.ratings, qualifying: { alice: 90 } } };

    expect(seasonSchema.safeParse(missing).error?.issues[0]?.message).toBe(
      'Every entry needs ratings',
    );
  });

  it('accepts a season in progress', () => {
    expect(seasonSchema.parse(season)).toEqual(season);
  });

  it.each([
    ['no qualifying failures', []],
    ['a car without a qualifying time at the back of the grid', [bruno]],
    ['every car without a qualifying time', [alice, bruno]],
  ])('accepts a result with %s', (_label, qualifyingFailures) => {
    const withFailures = {
      ...season,
      results: [{ ...result([alice, bruno]), qualifyingFailures }],
    };
    expect(seasonSchema.safeParse(withFailures).success).toBe(true);
  });

  it.each<[string, Partial<Season>]>([
    ['a driver entered twice', { entries: [alice, { ...alice, teamId: 'blue' }], results: [] }],
    ['a result at the wrong circuit', { calendar: ['south-park', 'north-ring'] }],
    [
      'more results than races',
      { calendar: ['north-ring'], results: twice(result([alice, bruno])) },
    ],
    ['a missing car', { results: [result([alice])] }],
    ['a car listed twice', { results: [result([alice], [alice])] }],
    ['a driver in the wrong team', { results: [result([alice, { ...bruno, teamId: 'red' }])] }],
    ['a car missing from the grid', { results: [result([alice, bruno], [], [alice])] }],
    ['a car on the grid twice', { results: [result([alice, bruno], [], [alice, alice])] }],
    [
      'a qualifying failure that is not at the back of the grid',
      { results: [{ ...result([alice, bruno]), qualifyingFailures: [alice] }] },
    ],
    [
      'qualifying failures out of grid order',
      { results: [{ ...result([alice, bruno]), qualifyingFailures: [bruno, alice] }] },
    ],
    [
      'more qualifying failures than cars',
      { results: [{ ...result([alice, bruno]), qualifyingFailures: [alice, bruno, bruno] }] },
    ],
  ])('rejects %s', (_label, override) => {
    expect(seasonSchema.safeParse({ ...season, ...override }).success).toBe(false);
  });
});

function twice<T>(value: T): T[] {
  return [value, value];
}
