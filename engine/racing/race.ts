/**
 * A race from its grid to its result, with no decisions on the way: every car on an AI strategy,
 * except the player's car when the player has planned one of their own.
 */
import type { Season } from '../season';
import type { RaceBalance } from './balance';
import { createRace, raceResultOf, runToFlag } from './raceState';
import type { Circuit, Entry, RaceResult, Strategy } from './schema';
import { aiStrategies } from './strategyOptions';

/** The strategy the player planned for their car, in place of its AI strategy. */
export interface PlayerStrategy {
  readonly driverId: string;
  readonly strategy: Strategy;
}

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
  /** The player's plan for their car. Without one, the player's car races its AI strategy. */
  readonly playerStrategy?: PlayerStrategy | undefined;
}

/**
 * The race: each car gets its AI strategy, the player's car the player's plan in its place if
 * there is one, the race state runs to the flag (the quick sim) and the finished race becomes the
 * result. AI strategies are drawn by grid slot, so the player's plan changes no other car's.
 * Throws when the grid does not hold every entry exactly once, when the player's car is not on
 * the grid, or when the player's plan breaks the pit rules (see `createRace`).
 */
export function simulateRace(input: RaceInput): RaceResult {
  const { seed, circuit, balance, entries, form, ratings, grid, qualifyingFailures } = input;
  const { playerStrategy } = input;
  const gridIds = new Set(grid.map((entry) => entry.driverId));
  if (grid.length !== entries.length || entries.some((entry) => !gridIds.has(entry.driverId))) {
    throw new RangeError('The grid must hold every entry exactly once');
  }
  if (playerStrategy && !gridIds.has(playerStrategy.driverId)) {
    throw new RangeError(`${playerStrategy.driverId} has a strategy but is not on the grid`);
  }

  const aiPicks = aiStrategies({ seed, circuit, grid, balance });
  const strategies = playerStrategy
    ? { ...aiPicks, [playerStrategy.driverId]: playerStrategy.strategy }
    : aiPicks;
  const race = createRace({ seed, circuit, grid, strategies, balance, form, ratings });
  return raceResultOf(runToFlag(race, balance), qualifyingFailures);
}
