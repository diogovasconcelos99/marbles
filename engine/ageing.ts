/**
 * Driver ageing between seasons. Young drivers improve, drivers in their prime hold their skill
 * and older drivers decline. There is no randomness: every driver follows the curve exactly, and
 * season form alone makes one season better or worse than another. Skills keep their decimals, so
 * changes of a fraction of a point add up. The shape of the curve lives under `ageing` in the
 * balance data.
 */
import { MAX_RATING, MIN_RATING, type Driver } from './domain';
import { closeGap } from './math';
import type { Balance, World } from './world';

/** The driver's age during the season raced in `year`, in whole years. */
export function ageIn(driver: Pick<Driver, 'birthYear'>, year: number): number {
  return year - driver.birthYear;
}

/**
 * The skill a driver gains (positive) or loses (negative) in the winter before a season raced at
 * `age`. A gain is the one made by a driver `growthReferenceGap` points below the top rating:
 * `agedSkill` scales it to the driver's own gap.
 */
export function skillChangeForAge(ageing: Balance['ageing'], age: number): number {
  const {
    growthReferenceAge,
    growthAtReferenceAge,
    peakFromAge,
    declineFromAge,
    declineReferenceAge,
    declineAtReferenceAge,
  } = ageing;

  if (age < peakFromAge) {
    const yearsToPeak = (peakFromAge - age) / (peakFromAge - growthReferenceAge);
    return growthAtReferenceAge * yearsToPeak ** 2;
  }
  if (age <= declineFromAge) return 0;

  const yearsInDecline = (age - declineFromAge) / (declineReferenceAge - declineFromAge);
  return -declineAtReferenceAge * yearsInDecline ** 2;
}

/**
 * A driver's skill after the winter before a season raced at `age`. Young drivers close part of
 * their gap to the top rating, the age's change for every `growthReferenceGap` points of it, so
 * worse drivers gain more and the field tightens without changing order. Declines are the same
 * for everyone.
 */
export function agedSkill(ageing: Balance['ageing'], skill: number, age: number): number {
  const change = skillChangeForAge(ageing, age);
  const changed =
    change > 0 ? closeGap(skill, MAX_RATING, change / ageing.growthReferenceGap) : skill + change;
  return Math.min(MAX_RATING, Math.max(MIN_RATING, changed));
}

/**
 * The world with every driver's skills aged for the season raced in `year`. Race and qualifying
 * pace follow the same rule separately, so a driver keeps being better on Saturday or Sunday.
 */
export function ageDrivers(world: World, year: number): World {
  const { ageing } = world.balance;

  const drivers = world.drivers.map((driver) => {
    const age = ageIn(driver, year);
    return {
      ...driver,
      racePace: agedSkill(ageing, driver.racePace, age),
      qualifyingPace: agedSkill(ageing, driver.qualifyingPace, age),
    };
  });
  return { ...world, drivers };
}
