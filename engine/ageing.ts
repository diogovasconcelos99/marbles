/**
 * Driver ageing between seasons. Young drivers improve, drivers in their prime hold their skill
 * and older drivers decline. There is no randomness: every driver follows the curve exactly, and
 * season form alone makes one season better or worse than another. Skills keep their decimals, so
 * changes of a fraction of a point add up. The shape of the curve lives under `ageing` in the
 * balance data.
 */
import { clampRating, isActive, MAX_RATING, overallPace, type Driver, type Season } from './domain';
import { closeGap, squaredRamp } from './math';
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
export function agedSkill(ageing: Balance['ageing'], skill: number, age: number): number {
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
  ageing: Balance['ageing'],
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

/**
 * The skill a driver had before the winter that ages them for a season raced at `age`: the
 * inverse of `agedSkill`. Exact while the skill stayed inside the rating range, as it does in play.
 */
export function unagedSkill(ageing: Balance['ageing'], skill: number, age: number): number {
  const change = skillChangeForAge(ageing, age);
  if (change <= 0) return clampRating(skill - change);
  const share = change / ageing.growthReferenceGap;
  return clampRating((skill - share * MAX_RATING) / (1 - share));
}

/** A driver's race and qualifying pace for one season. */
export interface SeasonPaces {
  readonly race: number;
  readonly qualifying: number;
}

/**
 * The paces a driver had in `year`, raced or not. A season that recorded them, raced or as a free
 * agent, gives them directly. Older seasons recorded only the drivers on the grid; for those,
 * since paces change only through ageing, which has no randomness, they follow from a season
 * whose paces are known: aged forward from the closest earlier one, or, with none before (a
 * prospect yet to debut), unaged back from the closest later one. Known paces are the recorded
 * ones, and an active driver's current ones for the last of `seasons`.
 */
export function pacesIn(
  ageing: Balance['ageing'],
  driver: Pick<Driver, 'id' | 'birthYear' | 'racePace' | 'qualifyingPace' | 'retiredAfter'>,
  seasons: readonly Season[],
  year: number,
): SeasonPaces {
  const known: { year: number; paces: SeasonPaces }[] = seasons.flatMap((season) => {
    const race = season.ratings.race[driver.id];
    const qualifying = season.ratings.qualifying[driver.id];
    if (race !== undefined && qualifying !== undefined) {
      return [{ year: season.year, paces: { race, qualifying } }];
    }
    const asFreeAgent = season.ratings.freeAgents?.[driver.id];
    return asFreeAgent ? [{ year: season.year, paces: asFreeAgent }] : [];
  });
  const lastSeason = seasons.at(-1);
  if (lastSeason && isActive(driver) && !known.some((k) => k.year === lastSeason.year)) {
    known.push({
      year: lastSeason.year,
      paces: { race: driver.racePace, qualifying: driver.qualifyingPace },
    });
  }

  const earlier = known.filter((k) => k.year <= year).at(-1);
  if (earlier) {
    let { race, qualifying } = earlier.paces;
    for (let next = earlier.year + 1; next <= year; next++) {
      const age = ageIn(driver, next);
      race = agedSkill(ageing, race, age);
      qualifying = agedSkill(ageing, qualifying, age);
    }
    return { race, qualifying };
  }

  const later = known.find((k) => k.year > year);
  if (!later) return { race: driver.racePace, qualifying: driver.qualifyingPace };
  let { race, qualifying } = later.paces;
  for (let season = later.year; season > year; season--) {
    const age = ageIn(driver, season);
    race = unagedSkill(ageing, race, age);
    qualifying = unagedSkill(ageing, qualifying, age);
  }
  return { race, qualifying };
}
