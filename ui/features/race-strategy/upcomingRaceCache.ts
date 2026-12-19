import { upcomingRaceWeekend, type GameState, type UpcomingRaceWeekend } from '../../../engine';

/*
 * Game states are immutable: every action that changes the game makes a new object. The next race
 * weekend is fully seeded by the state, so it never changes for one object. Working it out runs
 * qualifying and every car's AI strategy, so Next race, every render of the strategy screen and
 * every check of the plan being edited share one computation. A state no longer referenced drops
 * out with its weekend. Undefined, for a player who is not racing, is kept too.
 */
const cache = new WeakMap<GameState, UpcomingRaceWeekend | undefined>();

/** The player's next race weekend up to the start, or undefined when they are not racing it. */
export function upcomingRaceWeekendOf(game: GameState): UpcomingRaceWeekend | undefined {
  if (cache.has(game)) return cache.get(game);
  const upcoming = upcomingRaceWeekend(game);
  cache.set(game, upcoming);
  return upcoming;
}
