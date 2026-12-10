/**
 * Car development between seasons. Each car keeps last year's rating plus a seeded change, so
 * teams tend to stay where they are. Winters before new regulations shuffle the order more.
 *
 * The field's average rating is held where it was and its spread at the configured `carSpread`,
 * so ratings do not creep up or down over the decades and the gap between front and back stays
 * the same: only the order moves. Every rating also stays within the configured range.
 * Reliability does not change yet.
 */
import { nextGaussian, type Rng } from './rng';
import type { World } from './world';

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** Standard deviation: how far, typically, the values sit from their average. */
const standardDeviation = (values: readonly number[]) => {
  const mean = average(values);
  return Math.sqrt(average(values.map((value) => (value - mean) ** 2)));
};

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
  let pointsToHandOut = targetTotal - wholeRatings.reduce((sum, rating) => sum + rating, 0);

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
  const { yearlySwing, regulationSwing, carSpread, minCarRating, maxCarRating } =
    world.balance.development;
  const typicalChange = isRegulationYear(world, year) ? regulationSwing : yearlySwing;
  const lastYearRatings = world.teams.map((team) => team.carRating);

  // 1. Every car changes by a random amount, typically `typicalChange` points either way.
  const changedRatings = lastYearRatings.map((rating) => {
    const randomChange = nextGaussian(rng);
    rng = randomChange.rng;
    return rating + randomChange.value * typicalChange;
  });

  // 2. Random changes alone would spread the field further every year, so put the field's
  //    average back where it was and its spread back to `carSpread`.
  const rescaledRatings = rescale(changedRatings, average(lastYearRatings), carSpread);

  // 3. Whole ratings, without losing any points from the field's total.
  const fieldTotal = lastYearRatings.reduce((sum, rating) => sum + rating, 0);
  const newRatings = roundKeepingTotal(rescaledRatings, fieldTotal);

  const withinRange = (rating: number) => Math.min(maxCarRating, Math.max(minCarRating, rating));
  const teams = world.teams.map((team, index) => ({
    ...team,
    carRating: withinRange(newRatings[index] ?? team.carRating),
  }));
  return { world: { ...world, teams }, rng };
}
