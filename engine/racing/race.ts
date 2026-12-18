/** A race from its grid to its result, with no decisions on the way: every car on an AI strategy. */
import type { Season } from '../season';
import type { RaceBalance } from './balance';
import { createRace, raceResultOf, runToFlag } from './raceState';
import type { Circuit, Entry, RaceResult } from './schema';
import { aiStrategies } from './strategyOptions';

export interface RaceInput {
  /** The race seed, an unsigned 32-bit integer, which qualifying used before the race. */
  readonly seed: number;
  readonly circuit: Circuit;
  readonly balance: RaceBalance;
  readonly entries: Season['entries'];
  readonly form: Season['form'];
  /** The ratings the season is raced with. */
  readonly ratings: Season['ratings'];
  /** Every entry in starting order, from qualifying. */
  readonly grid: readonly Entry[];
  /** The cars that set no time in qualifying, recorded in the result. */
  readonly qualifyingFailures: readonly Entry[];
}

/**
 * The race: each car gets its AI strategy, the race state runs to the flag (the quick sim) and the
 * finished race becomes the result. Throws when the grid does not hold every entry exactly once.
 */
export function simulateRace(input: RaceInput): RaceResult {
  const { seed, circuit, balance, entries, form, ratings, grid, qualifyingFailures } = input;
  const gridIds = new Set(grid.map((entry) => entry.driverId));
  if (grid.length !== entries.length || entries.some((entry) => !gridIds.has(entry.driverId))) {
    throw new RangeError('The grid must hold every entry exactly once');
  }

  const strategies = aiStrategies({ seed, circuit, grid, balance });
  const race = createRace({ seed, circuit, grid, strategies, balance, form, ratings });
  return raceResultOf(runToFlag(race, balance), qualifyingFailures);
}
