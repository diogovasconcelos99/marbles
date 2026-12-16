import { describe, expect, it } from 'vitest';
import { MAX_NAME_LENGTH } from '../shared';
import { driverSchema, isActive, isProspect, isRookieIn, overallPace } from './schema';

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

describe('driver schema', () => {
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
});
