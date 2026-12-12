import { describe, expect, it } from 'vitest';
import { driverSchema, seasonSchema, teamSchema, type Season } from './domain';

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

describe('domain schemas', () => {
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
  ])('rejects %s', (_label, override) => {
    expect(seasonSchema.safeParse({ ...season, ...override }).success).toBe(false);
  });

  it.each([-1, 100])('rejects the race pace %s', (racePace) => {
    const driver = { id: 'alice', name: 'Alice', birthYear: 2000, racePace, qualifyingPace: 80 };
    expect(driverSchema.safeParse(driver).success).toBe(false);
  });

  it.each([-1, 100])('rejects the qualifying pace %s', (qualifyingPace) => {
    const driver = { id: 'alice', name: 'Alice', birthYear: 2000, racePace: 80, qualifyingPace };
    expect(driverSchema.safeParse(driver).success).toBe(false);
  });

  it('accepts paces with decimals', () => {
    const driver = {
      id: 'alice',
      name: 'Alice',
      birthYear: 2000,
      racePace: 80.25,
      qualifyingPace: 81.5,
    };
    expect(driverSchema.safeParse(driver).success).toBe(true);
  });

  it('needs a qualifying pace', () => {
    const driver = { id: 'alice', name: 'Alice', birthYear: 2000, racePace: 80 };
    expect(driverSchema.safeParse(driver).success).toBe(false);
  });

  it('accepts a driver with a whole birth year and rejects any other', () => {
    const driver = {
      id: 'alice',
      name: 'Alice',
      birthYear: 2000,
      racePace: 80,
      qualifyingPace: 80,
    };
    expect(driverSchema.safeParse(driver).success).toBe(true);
    expect(driverSchema.safeParse({ ...driver, birthYear: 2000.5 }).success).toBe(false);
  });

  it('accepts a car rating with decimals and rejects one out of range', () => {
    const team = { id: 'red', name: 'Red', carRating: 80.5, reliability: 0.9 };
    expect(teamSchema.safeParse(team).success).toBe(true);
    expect(teamSchema.safeParse({ ...team, carRating: 99.1 }).success).toBe(false);
    expect(teamSchema.safeParse({ ...team, carRating: -0.1 }).success).toBe(false);
  });

  it('rejects a reliability above 1', () => {
    const team = { id: 'red', name: 'Red', carRating: 80, reliability: 1.1 };
    expect(teamSchema.safeParse(team).success).toBe(false);
  });
});

function twice<T>(value: T): T[] {
  return [value, value];
}
