/**
 * Driver ageing between seasons. Young drivers improve, drivers in their prime hold their skill
 * and older drivers decline. There is no randomness: every driver follows the curve exactly, and
 * season form alone makes one season better or worse than another. Skills keep their decimals, so
 * changes of a fraction of a point add up. The shape of the curve lives under `ageing` in the
 * balance data.
 */
import { MAX_RATING, MIN_RATING, type Driver } from './domain';
import type { Balance, World } from './world';

/** The driver's age during the season raced in `year`, in whole years. */
export function ageIn(driver: Pick<Driver, 'birthYear'>, year: number): number {
  return year - driver.birthYear;
}

/**
 * The skill a driver gains (positive) or loses (negative) in the winter before a season raced at
 * `age`, before the slowdown near the top rating.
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
 * How much of a gain a driver keeps at `skill`: all of it until they are within
 * `growthSlowsWithin` points of the top rating, then less the closer they get.
 */
export function growthKept(ageing: Balance['ageing'], skill: number): number {
  return Math.min(1, Math.max(0, (MAX_RATING - skill) / ageing.growthSlowsWithin));
}

/** The world with every driver's skill aged for the season raced in `year`. */
export function ageDrivers(world: World, year: number): World {
  const { ageing } = world.balance;

  const drivers = world.drivers.map((driver) => {
    const change = skillChangeForAge(ageing, ageIn(driver, year));
    const keptChange = change > 0 ? change * growthKept(ageing, driver.skill) : change;
    const skill = Math.min(MAX_RATING, Math.max(MIN_RATING, driver.skill + keptChange));
    return { ...driver, skill };
  });
  return { ...world, drivers };
}
