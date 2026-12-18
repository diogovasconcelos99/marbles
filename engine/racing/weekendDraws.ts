/**
 * How a race weekend shares out the draws of its race seed, in the order the weekend runs: first
 * qualifying, then the AI strategies, then the race. Qualifying and the strategies take a fixed
 * number of draws for each car, so where each of them starts depends only on how many cars there
 * are. The race comes last because its draws grow with its laps: whatever it draws in future goes
 * on the end without moving qualifying or the strategies.
 */

/**
 * The draws qualifying takes for each car, one car after another in entry order: 12 for its noise
 * and 1 for its failure roll. Qualifying starts at the seed's first draw.
 */
export const QUALIFYING_DRAWS_PER_CAR = 13;

/** The draws each car's AI strategy takes: one to pick its plan and one to move each of its stops. */
export const STRATEGY_DRAWS_PER_CAR = 3;

/** Where the AI strategies' draws start: after every car's qualifying draws. */
export function firstStrategyDraw(carCount: number): number {
  return carCount * QUALIFYING_DRAWS_PER_CAR;
}

/** Where the race's own draws start: after the qualifying and strategy draws of every car. */
export function firstRaceDraw(carCount: number): number {
  return carCount * (QUALIFYING_DRAWS_PER_CAR + STRATEGY_DRAWS_PER_CAR);
}
