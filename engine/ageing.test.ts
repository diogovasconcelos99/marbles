import { describe, expect, it } from 'vitest';
import { ageDrivers, ageIn, growthKept, skillChangeForAge } from './ageing';
import { MAX_RATING, type Driver } from './domain';
import { loadSeedWorld } from './seed';
import { balanceSchema, type World } from './world';

const seedWorld = loadSeedWorld();
const { ageing } = seedWorld.balance;
const YEAR = 2030;

/** The seed world with only these drivers. */
const worldWith = (drivers: readonly Driver[]): World => ({ ...seedWorld, drivers });

const driverAged = (age: number, skill: number, id = `driver-${age}-${skill}`): Driver => ({
  id,
  name: id,
  birthYear: YEAR - age,
  skill,
});

const skillsAfterAgeing = (drivers: readonly Driver[]) =>
  ageDrivers(worldWith(drivers), YEAR).drivers.map((d) => d.skill);

describe('ageIn', () => {
  it('counts whole years from the birth year', () => {
    expect(ageIn({ birthYear: 1997 }, 2026)).toBe(29);
  });
});

describe('skillChangeForAge', () => {
  const change = (age: number) => skillChangeForAge(ageing, age);

  it('matches the reference points of the curve', () => {
    expect(change(ageing.growthReferenceAge)).toBe(ageing.growthAtReferenceAge);
    expect(change(ageing.declineReferenceAge)).toBe(-ageing.declineAtReferenceAge);
  });

  it('holds skill from the peak until the decline starts', () => {
    for (let age = ageing.peakFromAge; age <= ageing.declineFromAge; age++) {
      expect(change(age)).toBe(0);
    }
  });

  it('gains less every year until the peak', () => {
    for (let age = 16; age < ageing.peakFromAge; age++) {
      expect(change(age)).toBeGreaterThan(change(age + 1));
    }
    expect(change(ageing.peakFromAge - 1)).toBeGreaterThan(0);
  });

  it('loses more every year after the decline starts', () => {
    for (let age = ageing.declineFromAge; age < 55; age++) {
      expect(change(age + 1)).toBeLessThan(change(age));
    }
  });

  it('follows a parabola on both sides', () => {
    const halfwayToPeak = (ageing.growthReferenceAge + ageing.peakFromAge) / 2;
    const halfwayInDecline = (ageing.declineFromAge + ageing.declineReferenceAge) / 2;

    expect(change(halfwayToPeak)).toBeCloseTo(ageing.growthAtReferenceAge / 4);
    expect(change(halfwayInDecline)).toBeCloseTo(-ageing.declineAtReferenceAge / 4);
  });
});

describe('growthKept', () => {
  it('keeps every gain until a driver nears the top rating', () => {
    expect(growthKept(ageing, MAX_RATING - ageing.growthSlowsWithin)).toBe(1);
    expect(growthKept(ageing, 60)).toBe(1);
  });

  it('keeps less of it the closer the driver is to the top', () => {
    expect(growthKept(ageing, MAX_RATING - ageing.growthSlowsWithin / 2)).toBeCloseTo(0.5);
    expect(growthKept(ageing, MAX_RATING)).toBe(0);
  });
});

describe('ageDrivers', () => {
  it('moves each skill by exactly the change for its age, keeping the decimals', () => {
    const young = driverAged(19, 70);
    const prime = driverAged(30, 90);
    const old = driverAged(38, 80);

    expect(skillsAfterAgeing([young, prime, old])).toEqual([
      70 + skillChangeForAge(ageing, 19),
      90,
      80 + skillChangeForAge(ageing, 38),
    ]);
  });

  it('lets small changes add up over the years', () => {
    let world = worldWith([driverAged(34, 80)]);
    for (let year = YEAR; year < YEAR + 4; year++) world = ageDrivers(world, year);

    const totalChange = [34, 35, 36, 37].reduce(
      (sum, age) => sum + skillChangeForAge(ageing, age),
      0,
    );
    expect(world.drivers[0]?.skill).toBeCloseTo(80 + totalChange);
    expect(totalChange).toBeLessThan(0);
  });

  it('slows the gains of young drivers near the top rating', () => {
    const [nearTop] = skillsAfterAgeing([driverAged(19, 94)]);

    expect(nearTop).toBeCloseTo(
      94 + skillChangeForAge(ageing, 19) * ((MAX_RATING - 94) / ageing.growthSlowsWithin),
    );
    expect(skillsAfterAgeing([driverAged(19, MAX_RATING)])).toEqual([MAX_RATING]);
  });

  it('keeps every skill within range', () => {
    expect(skillsAfterAgeing([driverAged(70, 1)])).toEqual([0]);
  });

  it('changes only skills', () => {
    const aged = ageDrivers(seedWorld, YEAR);

    expect(aged.teams).toBe(seedWorld.teams);
    expect(aged.entries).toBe(seedWorld.entries);
    expect(aged.balance).toBe(seedWorld.balance);
    expect(aged.drivers.map(({ id, name, birthYear }) => ({ id, name, birthYear }))).toEqual(
      seedWorld.drivers.map(({ id, name, birthYear }) => ({ id, name, birthYear })),
    );
  });
});

describe('ageing balance', () => {
  it('rejects ages out of order', () => {
    const balance = {
      ...seedWorld.balance,
      ageing: { ...ageing, peakFromAge: 34, declineFromAge: 33 },
    };
    expect(balanceSchema.safeParse(balance).success).toBe(false);
  });
});
