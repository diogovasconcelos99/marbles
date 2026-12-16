import { describe, expect, it } from 'vitest';
import {
  clampRating,
  driverSchema,
  isActive,
  isProspect,
  isRookieIn,
  MAX_NAME_LENGTH,
  MAX_RATING,
  MIN_RATING,
  overallPace,
  seasonSchema,
  seatSchema,
  teamSchema,
  type Season,
} from './domain';

/** Every driver field but the paces. */
const ALICE = {
  id: 'alice',
  name: 'Alice',
  nationality: 'Italy',
  birthYear: 2000,
  debutYear: 2018,
};

/** `item` without `key`. */
const without = (item: object, key: string) =>
  Object.fromEntries(Object.entries(item).filter(([field]) => field !== key));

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

  it('rejects an id that every object already has, like constructor', () => {
    const team = { id: 'red', name: 'Red', carRating: 80, reliability: 0.9 };
    expect(teamSchema.safeParse(team).success).toBe(true);
    for (const reservedId of ['constructor', '__proto__']) {
      expect(teamSchema.safeParse({ ...team, id: reservedId }).success, reservedId).toBe(false);
    }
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

  it.each([-1, 100])('rejects the race pace %s', (racePace) => {
    const driver = { ...ALICE, racePace, qualifyingPace: 80 };
    expect(driverSchema.safeParse(driver).success).toBe(false);
  });

  it.each([-1, 100])('rejects the qualifying pace %s', (qualifyingPace) => {
    const driver = { ...ALICE, racePace: 80, qualifyingPace };
    expect(driverSchema.safeParse(driver).success).toBe(false);
  });

  it('accepts paces with decimals', () => {
    const driver = {
      ...ALICE,
      racePace: 80.25,
      qualifyingPace: 81.5,
    };
    expect(driverSchema.safeParse(driver).success).toBe(true);
  });

  it('needs a qualifying pace', () => {
    const driver = { ...ALICE, racePace: 80 };
    expect(driverSchema.safeParse(driver).success).toBe(false);
  });

  it('accepts a driver with a whole birth year and rejects any other', () => {
    const driver = {
      ...ALICE,
      racePace: 80,
      qualifyingPace: 80,
    };
    expect(driverSchema.safeParse(driver).success).toBe(true);
    expect(driverSchema.safeParse({ ...driver, birthYear: 2000.5 }).success).toBe(false);
  });

  it('accepts an active driver and one retired after their debut, never before it', () => {
    const driver = { ...ALICE, racePace: 80, qualifyingPace: 80 };
    expect(driverSchema.safeParse(driver).success).toBe(true);
    const retired = { ...driver, retirementReason: 'age' };
    expect(driverSchema.safeParse({ ...retired, retiredAfter: 2018 }).success).toBe(true);
    expect(driverSchema.safeParse({ ...retired, retiredAfter: 2017 }).success).toBe(false);
  });

  it('has a retirement reason exactly when retired', () => {
    const driver = { ...ALICE, racePace: 80, qualifyingPace: 80 };
    expect(
      driverSchema.safeParse({ ...driver, retiredAfter: 2018, retirementReason: 'seatless' })
        .success,
    ).toBe(true);
    expect(driverSchema.safeParse({ ...driver, retiredAfter: 2018 }).success).toBe(false);
    expect(driverSchema.safeParse({ ...driver, retirementReason: 'age' }).success).toBe(false);
    expect(
      driverSchema.safeParse({ ...driver, retiredAfter: 2018, retirementReason: 'bored' }).success,
    ).toBe(false);
  });

  it('needs a nationality', () => {
    const driver = { ...ALICE, racePace: 80, qualifyingPace: 80 };
    expect(driverSchema.safeParse(without(driver, 'nationality')).success).toBe(false);
  });

  it('accepts a name up to the longest allowed and rejects a longer one', () => {
    const driver = { ...ALICE, racePace: 80, qualifyingPace: 80 };
    const longestName = 'A'.repeat(MAX_NAME_LENGTH);

    expect(driverSchema.safeParse({ ...driver, name: longestName }).success).toBe(true);
    expect(driverSchema.safeParse({ ...driver, name: `${longestName}A` }).success).toBe(false);
    expect(driverSchema.safeParse({ ...driver, nationality: `${longestName}A` }).success).toBe(
      false,
    );
  });

  it('has a debut year, a prospect year or both, never neither', () => {
    const prospect = without({ ...ALICE, racePace: 80, qualifyingPace: 80 }, 'debutYear');
    expect(driverSchema.safeParse({ ...prospect, prospectSince: 2018 }).success).toBe(true);
    expect(driverSchema.safeParse(prospect).success).toBe(false);
    expect(
      driverSchema.safeParse({ ...prospect, prospectSince: 2018, debutYear: 2019 }).success,
    ).toBe(true);
  });

  it('never debuts a driver before the season they joined the pool for', () => {
    const prospect = without({ ...ALICE, racePace: 80, qualifyingPace: 80 }, 'debutYear');
    expect(
      driverSchema.safeParse({ ...prospect, prospectSince: 2018, debutYear: 2018 }).success,
    ).toBe(true);
    expect(
      driverSchema.safeParse({ ...prospect, prospectSince: 2018, debutYear: 2017 }).success,
    ).toBe(false);
  });

  it('never retires a prospect, who has no debut to retire after', () => {
    const prospect = without({ ...ALICE, racePace: 80, qualifyingPace: 80 }, 'debutYear');
    expect(
      driverSchema.safeParse({
        ...prospect,
        prospectSince: 2018,
        retiredAfter: 2020,
        retirementReason: 'age',
      }).success,
    ).toBe(false);
  });

  it('tells prospects, who have never raced, from drivers with a debut', () => {
    expect(isProspect(ALICE)).toBe(false);
    expect(isProspect({})).toBe(true);
  });

  it('gives every seat a whole contract year', () => {
    expect(seatSchema.safeParse({ ...alice, contractUntil: 2027 }).success).toBe(true);
    expect(seatSchema.safeParse(alice).success).toBe(false);
    expect(seatSchema.safeParse({ ...alice, contractUntil: 2027.5 }).success).toBe(false);
  });

  it('keeps ratings within the rating range', () => {
    expect(clampRating(-3)).toBe(MIN_RATING);
    expect(clampRating(84.25)).toBe(84.25);
    expect(clampRating(104)).toBe(MAX_RATING);
  });

  it('averages race and qualifying pace into an overall pace', () => {
    expect(overallPace({ racePace: 90, qualifyingPace: 87 })).toBe(88.5);
  });

  it('tells active drivers from retired ones', () => {
    expect(isActive({})).toBe(true);
    expect(isActive({ retiredAfter: 2030 })).toBe(false);
  });

  it('counts a driver as a rookie in their debut season only', () => {
    expect(isRookieIn(ALICE, 2018)).toBe(true);
    expect(isRookieIn(ALICE, 2019)).toBe(false);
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
