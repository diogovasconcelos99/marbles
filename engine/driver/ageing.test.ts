import { describe, expect, it } from 'vitest';
import { MAX_RATING } from '../shared';
import { fakeWorld } from '../testing/fakeWorld';
import { balanceSchema, type World } from '../world';
import { ageDrivers, ageIn, agedSkill, projectedOverallPace, skillChangeForAge } from './ageing';
import { overallPace, type Driver } from './schema';

const baseWorld = fakeWorld;
const { ageing } = baseWorld.balance;
const YEAR = 2030;

/** The fake world with only these drivers. */
const worldWith = (drivers: readonly Driver[]): World => ({ ...baseWorld, drivers });

const driverAged = (
  age: number,
  skill: number,
  id = `driver-${age}-${skill}`,
  qualifyingPace = skill,
): Driver => ({
  id,
  name: id,
  nationality: 'United Kingdom',
  birthYear: YEAR - age,
  debutYear: YEAR - 2,
  racePace: skill,
  qualifyingPace,
});

const skillsAfterAgeing = (drivers: readonly Driver[]) =>
  ageDrivers(worldWith(drivers), YEAR).drivers.map((d) => d.racePace);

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

describe('agedSkill', () => {
  const youngAge = 19;
  const gain = skillChangeForAge(ageing, youngAge);
  const atReferenceGap = MAX_RATING - ageing.growthReferenceGap;

  it("gains exactly the curve's change at the reference gap to the top", () => {
    expect(agedSkill(ageing, atReferenceGap, youngAge)).toBeCloseTo(atReferenceGap + gain);
  });

  it('scales gains with the gap to the top rating, with no cap', () => {
    const halfTheGap = MAX_RATING - ageing.growthReferenceGap / 2;
    const twiceTheGap = MAX_RATING - ageing.growthReferenceGap * 2;

    expect(agedSkill(ageing, halfTheGap, youngAge) - halfTheGap).toBeCloseTo(gain / 2);
    expect(agedSkill(ageing, twiceTheGap, youngAge) - twiceTheGap).toBeCloseTo(gain * 2);
    expect(agedSkill(ageing, MAX_RATING, youngAge)).toBe(MAX_RATING);
  });

  it('brings young drivers closer together without changing their order', () => {
    const neighbours = [
      [60, 70],
      [70, 80],
      [80, 90],
      [90, 98],
    ] as const;

    for (const [lower, higher] of neighbours) {
      const agedLower = agedSkill(ageing, lower, youngAge);
      const agedHigher = agedSkill(ageing, higher, youngAge);

      expect(agedHigher).toBeGreaterThan(agedLower);
      expect(agedHigher - agedLower).toBeLessThan(higher - lower);
    }
  });

  it('declines by the same amount at every skill', () => {
    const loss = skillChangeForAge(ageing, 40);

    expect(agedSkill(ageing, 70, 40)).toBeCloseTo(70 + loss);
    expect(agedSkill(ageing, 95, 40)).toBeCloseTo(95 + loss);
  });

  it('keeps every skill within range', () => {
    expect(agedSkill(ageing, 1, 70)).toBe(0);
  });
});

describe('ageDrivers', () => {
  it('moves each skill by exactly the change for its age and skill, keeping the decimals', () => {
    const young = driverAged(19, 70);
    const prime = driverAged(30, 90);
    const old = driverAged(38, 80);

    expect(skillsAfterAgeing([young, prime, old])).toEqual([
      agedSkill(ageing, 70, 19),
      90,
      80 + skillChangeForAge(ageing, 38),
    ]);
    expect(agedSkill(ageing, 70, 19) % 1).not.toBe(0);
  });

  it('lets small changes add up over the years', () => {
    let world = worldWith([driverAged(34, 80)]);
    for (let year = YEAR; year < YEAR + 4; year++) world = ageDrivers(world, year);

    const totalChange = [34, 35, 36, 37].reduce(
      (sum, age) => sum + skillChangeForAge(ageing, age),
      0,
    );
    expect(world.drivers[0]?.racePace).toBeCloseTo(80 + totalChange);
    expect(totalChange).toBeLessThan(0);
  });

  it('ages qualifying pace by the same rule, separately from race pace', () => {
    const youngSaturdaySpecialist = driverAged(19, 75, 'young', 85);
    const oldRacer = driverAged(40, 88, 'old', 84);
    const [young, old] = ageDrivers(worldWith([youngSaturdaySpecialist, oldRacer]), YEAR).drivers;

    expect(young?.racePace).toBe(agedSkill(ageing, 75, 19));
    expect(young?.qualifyingPace).toBe(agedSkill(ageing, 85, 19));
    expect(old?.racePace).toBe(agedSkill(ageing, 88, 40));
    expect(old?.qualifyingPace).toBe(agedSkill(ageing, 84, 40));
  });

  it('leaves retired drivers with the skills they last raced with', () => {
    const retired = { ...driverAged(40, 88), retiredAfter: YEAR - 1 };
    const [aged] = ageDrivers(worldWith([retired]), YEAR).drivers;

    expect(aged).toEqual(retired);
  });

  it('changes only skills', () => {
    const aged = ageDrivers(baseWorld, YEAR);

    expect(aged.teams).toBe(baseWorld.teams);
    expect(aged.entries).toBe(baseWorld.entries);
    expect(aged.balance).toBe(baseWorld.balance);
    expect(aged.drivers.map(({ id, name, birthYear }) => ({ id, name, birthYear }))).toEqual(
      baseWorld.drivers.map(({ id, name, birthYear }) => ({ id, name, birthYear })),
    );
  });
});

describe('projectedOverallPace', () => {
  it('is the overall pace now when looking no seasons ahead', () => {
    expect(projectedOverallPace(ageing, driverAged(20, 80, 'kid', 84), YEAR, 0)).toBe(82);
  });

  it('ages race and qualifying pace a season at a time, at the age of each season', () => {
    const kid = driverAged(20, 80, 'kid', 84);
    const race = agedSkill(ageing, agedSkill(ageing, 80, 21), 22);
    const qualifying = agedSkill(ageing, agedSkill(ageing, 84, 21), 22);

    expect(projectedOverallPace(ageing, kid, YEAR, 2)).toBe(
      overallPace({ racePace: race, qualifyingPace: qualifying }),
    );
  });

  it('rises for the young, holds in the prime and falls for veterans', () => {
    const ahead = (age: number) => projectedOverallPace(ageing, driverAged(age, 85), YEAR, 3);
    expect(ahead(19)).toBeGreaterThan(85);
    expect(ahead(29)).toBe(85);
    expect(ahead(40)).toBeLessThan(85);
  });
});

describe('ageing balance', () => {
  it('rejects ages out of order', () => {
    const balance = {
      ...baseWorld.balance,
      ageing: { ...ageing, peakFromAge: 34, declineFromAge: 33 },
    };
    expect(balanceSchema.safeParse(balance).success).toBe(false);
  });
});
