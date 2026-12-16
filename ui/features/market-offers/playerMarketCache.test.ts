import { describe, expect, it, vi } from 'vitest';
import { upcomingPlayerMarket, type GameState, type PlayerMarket } from '../../../engine';
import { fakeCareer } from '../../testing/fakeCareer';
import { playerMarketOf } from './playerMarketCache';

vi.mock('../../../engine');

const fakeGame = (): GameState =>
  ({ schemaVersion: 1, seed: 7, career: fakeCareer() }) as unknown as GameState;

const fakePlayerMarket = (lastChance = false): PlayerMarket => ({ offers: [], lastChance });

describe('playerMarketOf', () => {
  it("asks the engine for the player's market in the coming winter", () => {
    const game = fakeGame();
    const playerMarket = fakePlayerMarket();
    vi.mocked(upcomingPlayerMarket).mockReturnValue(playerMarket);

    expect(playerMarketOf(game)).toBe(playerMarket);
    expect(upcomingPlayerMarket).toHaveBeenCalledWith(game);
  });

  it('works out the market of one game state once', () => {
    const game = fakeGame();
    const playerMarket = fakePlayerMarket();
    vi.mocked(upcomingPlayerMarket).mockReturnValue(playerMarket);

    expect(playerMarketOf(game)).toBe(playerMarket);
    expect(playerMarketOf(game)).toBe(playerMarket);
    expect(upcomingPlayerMarket).toHaveBeenCalledTimes(1);
  });

  it('keeps that the player is not on the market, without asking again', () => {
    const game = fakeGame();
    vi.mocked(upcomingPlayerMarket).mockReturnValue(undefined);

    expect(playerMarketOf(game)).toBeUndefined();
    expect(playerMarketOf(game)).toBeUndefined();
    expect(upcomingPlayerMarket).toHaveBeenCalledTimes(1);
  });

  it('works it out again for a new game state, as every change to the game makes one', () => {
    const game = fakeGame();
    const before = fakePlayerMarket();
    const after = fakePlayerMarket(true);
    vi.mocked(upcomingPlayerMarket).mockReturnValueOnce(before).mockReturnValueOnce(after);

    expect(playerMarketOf(game)).toBe(before);
    expect(playerMarketOf({ ...game })).toBe(after);
    expect(upcomingPlayerMarket).toHaveBeenCalledTimes(2);
  });
});
