import { describe, expect, it } from 'vitest';
import {
  ageDrivers,
  ageIn,
  agedSkill,
  pacesIn,
  projectedOverallPace,
  skillChangeForAge,
  unagedSkill,
} from './ageing';
import { MAX_RATING, overallPace, type Driver, type Season } from './domain';
import { loadSeedWorld } from './seed';
import { balanceSchema, type World } from './world';

const seedWorld = loadSeedWorld();
const { ageing } = seedWorld.balance;
const YEAR = 2030;

/** The seed world with only these drivers. */
const worldWith = (drivers: readonly Driver[]): World => ({ ...seedWorld, drivers });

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
    const aged = ageDrivers(seedWorld, YEAR);

    expect(aged.teams).toBe(seedWorld.teams);
    expect(aged.entries).toBe(seedWorld.entries);
    expect(aged.balance).toBe(seedWorld.balance);
    expect(aged.drivers.map(({ id, name, birthYear }) => ({ id, name, birthYear }))).toEqual(
      seedWorld.drivers.map(({ id, name, birthYear }) => ({ id, name, birthYear })),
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

describe('unagedSkill', () => {
  it('undoes agedSkill while growing, in the prime and while declining', () => {
    for (const age of [18, 21, 25, 30, 34, 38, 42]) {
      for (const skill of [60, 75.5, 88.25]) {
        expect(unagedSkill(ageing, agedSkill(ageing, skill, age), age)).toBeCloseTo(skill, 9);
      }
    }
  });
});

describe('pacesIn', () => {
  /** A season that records only these paces. Nothing else of it is read. */
  const seasonWith = (year: number, paces: Record<string, [number, number]>): Season =>
    ({
      year,
      ratings: {
        cars: {},
        race: Object.fromEntries(Object.entries(paces).map(([id, [race]]) => [id, race])),
        qualifying: Object.fromEntries(Object.entries(paces).map(([id, [, q]]) => [id, q])),
      },
    }) as unknown as Season;
  const aged = (skill: number, driver: Driver, fromYear: number, toYear: number) => {
    let value = skill;
    for (let year = fromYear + 1; year <= toYear; year++) {
      value = agedSkill(ageing, value, ageIn(driver, year));
    }
    return value;
  };

  it('gives the recorded paces of a season raced', () => {
    const driver = driverAged(30, 85, 'ace');
    const seasons = [seasonWith(2028, { ace: [84, 83] }), seasonWith(2029, {})];

    expect(pacesIn(ageing, driver, seasons, 2028)).toEqual({ race: 84, qualifying: 83 });
  });

  it('gives the paces a season recorded for a free agent, over any worked out', () => {
    /* Retired, so the last season's paces aren't the current ones. */
    const driver = { ...driverAged(30, 85, 'free'), retiredAfter: 2030 };
    /* Paces no ageing would give, so they can only come from the record. */
    const recorded = {
      ...seasonWith(2029, {}),
      ratings: {
        cars: {},
        race: {},
        qualifying: {},
        freeAgents: { free: { race: 1, qualifying: 2 } },
      },
    } as unknown as Season;
    const seasons = [seasonWith(2028, { free: [84, 83] }), recorded, seasonWith(2030, {})];

    expect(pacesIn(ageing, driver, seasons, 2029)).toEqual({ race: 1, qualifying: 2 });
    expect(pacesIn(ageing, driver, seasons, 2030)).toEqual({
      race: aged(1, driver, 2029, 2030),
      qualifying: aged(2, driver, 2029, 2030),
    });
  });

  it('ages a driver who lost their seat forward from the last season raced', () => {
    const driver = { ...driverAged(23, 70, 'kid'), retiredAfter: 2031 };
    const seasons = [2028, 2029, 2030, 2031].map((year) =>
      seasonWith(year, year === 2028 ? { kid: [70, 72] } : {}),
    );

    expect(pacesIn(ageing, driver, seasons, 2030)).toEqual({
      race: aged(70, driver, 2028, 2030),
      qualifying: aged(72, driver, 2028, 2030),
    });
  });

  it("unages a prospect back from their current paces, before they've raced", () => {
    const driver = driverAged(20, 74, 'prospect', 71);
    const seasons = [2028, 2029, 2030].map((year) => seasonWith(year, {}));
    const earlier = pacesIn(ageing, driver, seasons, 2028);

    expect(aged(earlier.race, driver, 2028, 2030)).toBeCloseTo(74, 9);
    expect(aged(earlier.qualifying, driver, 2028, 2030)).toBeCloseTo(71, 9);
    expect(earlier.race).toBeLessThan(74);
  });

  it('unages from the debut season, the closest later one known', () => {
    const driver = driverAged(20, 90, 'rookie');
    const seasons = [seasonWith(2028, {}), seasonWith(2029, { rookie: [76, 75] })];
    const before = pacesIn(ageing, driver, seasons, 2028);

    expect(agedSkill(ageing, before.race, ageIn(driver, 2029))).toBeCloseTo(76, 9);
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
