/**
 * Car development between seasons. Under one set of regulations every car improves each winter
 * by closing part of its gap to the top rating, so worse cars gain more and the field tightens
 * year after year, with a small seeded change on top. New regulations reset the field: the order
 * shuffles, the average goes back to its configured value and the field spreads out wide again,
 * below a lower cap than usual.
 * Reliability does not change yet.
 */
import { MAX_RATING } from './domain';
import { average, closeGap, standardDeviation, sum } from './math';
import { nextGaussian, type Rng } from './rng';
import type { World } from './world';

/**
 * Moves and stretches `ratings` so their average becomes `targetAverage` and their standard
 * deviation becomes `targetSpread`, keeping their order and relative gaps.
 */
function rescale(
  ratings: readonly number[],
  targetAverage: number,
  targetSpread: number,
): number[] {
  const currentAverage = average(ratings);
  const currentSpread = standardDeviation(ratings);
  const stretch = currentSpread > 0 ? targetSpread / currentSpread : 1;
  return ratings.map((rating) => targetAverage + (rating - currentAverage) * stretch);
}

/**
 * Rounds every rating to a whole number while keeping their sum at `targetTotal`: each rating is
 * rounded down, then the ratings closest to their next whole point get the points still missing.
 */
function roundKeepingTotal(ratings: readonly number[], targetTotal: number): number[] {
  const wholeRatings = ratings.map(Math.floor);
  let pointsToHandOut = targetTotal - sum(wholeRatings);

  const closestToNextPoint = ratings
    .map((rating, index) => ({ index, fraction: rating - Math.floor(rating) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const { index } of closestToNextPoint) {
    if (pointsToHandOut <= 0) break;
    wholeRatings[index] = (wholeRatings[index] ?? 0) + 1;
    pointsToHandOut -= 1;
  }
  return wholeRatings;
}

/** True when `year` is the first season raced under new regulations. */
export function isRegulationYear(world: World, year: number): boolean {
  const { firstRegulationYear, regulationEvery } = world.balance.development;
  return year >= firstRegulationYear && (year - firstRegulationYear) % regulationEvery === 0;
}

/** The world with every car developed for the season raced in `year`. */
export function developCars(world: World, year: number, rng: Rng): { world: World; rng: Rng } {
  const {
    yearlySwing,
    regulationSwing,
    catchUpRate,
    newRegulationsAverage,
    newRegulationsSpread,
    newRegulationsMaxRating,
    minCarRating,
  } = world.balance.development;
  const newRegulations = isRegulationYear(world, year);
  const lastYearRatings = world.teams.map((team) => team.carRating);

  /*
   * 1. Under the same rules, every car closes part of its gap to the top rating. New rules wipe
   *    that progress out, so they start from last year's order instead.
   * 2. Every car also changes by a random amount, more before new regulations.
   */
  const changedRatings = lastYearRatings.map((rating) => {
    const randomChange = nextGaussian(rng);
    rng = randomChange.rng;
    const developed = newRegulations ? rating : closeGap(rating, MAX_RATING, catchUpRate);
    return developed + randomChange.value * (newRegulations ? regulationSwing : yearlySwing);
  });

  /*
   * 3. Whole ratings. New regulations also put the field's average and spread back to their
   *    starting values, without losing any points from the field's new total.
   */
  const newRatings = newRegulations
    ? roundKeepingTotal(
        rescale(changedRatings, newRegulationsAverage, newRegulationsSpread),
        Math.round(newRegulationsAverage * lastYearRatings.length),
      )
    : changedRatings.map(Math.round);

  /* New regulations start below their own, lower cap, so every car has room to develop. */
  const maxRating = newRegulations ? newRegulationsMaxRating : MAX_RATING;
  const withinRange = (rating: number) => Math.min(maxRating, Math.max(minCarRating, rating));
  const teams = world.teams.map((team, index) => ({
    ...team,
    carRating: withinRange(newRatings[index] ?? team.carRating),
  }));
  return { world: { ...world, teams }, rng };
}
