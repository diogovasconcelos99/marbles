/**
 * Driver ageing between seasons. Young drivers improve, drivers in their prime hold their skill
 * and older drivers decline. There is no randomness: every driver follows the curve exactly, and
 * season form alone makes one season better or worse than another. Skills keep their decimals, so
 * changes of a fraction of a point add up. The shape of the curve lives under `ageing` in the
 * balance data.
 */
import { clampRating, closeGap, MAX_RATING, squaredRamp } from '../shared';
import type { World } from '../world';
import type { AgeingBalance } from './balance';
import { isActive, overallPace, type Driver } from './schema';

/** The driver's age during the season raced in `year`, in whole years. */
export function ageIn(driver: Pick<Driver, 'birthYear'>, year: number): number {
  return year - driver.birthYear;
}

/**
 * The skill a driver gains (positive) or loses (negative) in the winter before a season raced at
 * `age`. A gain is the one made by a driver `growthReferenceGap` points below the top rating:
 * `agedSkill` scales it to the driver's own gap.
 */
export function skillChangeForAge(ageing: AgeingBalance, age: number): number {
  const {
    growthReferenceAge,
    growthAtReferenceAge,
    peakFromAge,
    declineFromAge,
    declineReferenceAge,
    declineAtReferenceAge,
  } = ageing;

  if (age < peakFromAge) {
    return squaredRamp(age, peakFromAge, growthReferenceAge, growthAtReferenceAge);
  }
  if (age <= declineFromAge) return 0;
  return -squaredRamp(age, declineFromAge, declineReferenceAge, declineAtReferenceAge);
}

/**
 * A driver's skill after the winter before a season raced at `age`. Young drivers close part of
 * their gap to the top rating, the age's change for every `growthReferenceGap` points of it, so
 * worse drivers gain more and the field tightens without changing order. Declines are the same
 * for everyone.
 */
export function agedSkill(ageing: AgeingBalance, skill: number, age: number): number {
  const change = skillChangeForAge(ageing, age);
  const changed =
    change > 0 ? closeGap(skill, MAX_RATING, change / ageing.growthReferenceGap) : skill + change;
  return clampRating(changed);
}

/**
 * The world with every active driver's skills aged for the season raced in `year`. Race and
 * qualifying pace follow the same rule separately, so a driver keeps being better on Saturday or
 * Sunday. Retired drivers keep the skills they last raced with.
 */
export function ageDrivers(world: World, year: number): World {
  const { ageing } = world.balance;

  const drivers = world.drivers.map((driver) => {
    if (!isActive(driver)) return driver;
    const age = ageIn(driver, year);
    return {
      ...driver,
      racePace: agedSkill(ageing, driver.racePace, age),
      qualifyingPace: agedSkill(ageing, driver.qualifyingPace, age),
    };
  });
  return { ...world, drivers };
}

/**
 * The driver's overall pace (race and qualifying pace averaged) `seasonsAhead` seasons after the
 * one raced in `year`, if they follow the ageing curve from the skills they have for `year`.
 */
export function projectedOverallPace(
  ageing: AgeingBalance,
  driver: Pick<Driver, 'birthYear' | 'racePace' | 'qualifyingPace'>,
  year: number,
  seasonsAhead: number,
): number {
  let { racePace, qualifyingPace } = driver;
  for (let ahead = 1; ahead <= seasonsAhead; ahead++) {
    const age = ageIn(driver, year + ahead);
    racePace = agedSkill(ageing, racePace, age);
    qualifyingPace = agedSkill(ageing, qualifyingPace, age);
  }
  return overallPace({ racePace, qualifyingPace });
}
