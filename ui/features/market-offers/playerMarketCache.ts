import { upcomingPlayerMarket, type GameState, type PlayerMarket } from '../../../engine';

/*
 * Game states are immutable: every action that changes the game makes a new object. The coming
 * winter is fully seeded by the state, so its player market never changes for one object. Working
 * it out simulates the whole winter, so Next season and every render of Offers, including the
 * returns from profiles opened there, share one computation. A state no longer referenced drops
 * out with its market. Undefined, for a player who is not on the market, is kept too.
 */
const cache = new WeakMap<GameState, PlayerMarket | undefined>();

/** The player's offers in the coming winter, or undefined when they are not on the market. */
export function playerMarketOf(game: GameState): PlayerMarket | undefined {
  if (cache.has(game)) return cache.get(game);
  const playerMarket = upcomingPlayerMarket(game);
  cache.set(game, playerMarket);
  return playerMarket;
}
