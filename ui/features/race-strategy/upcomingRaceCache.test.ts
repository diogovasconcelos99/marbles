import { describe, expect, it, vi } from 'vitest';
import { upcomingRaceWeekend, type GameState, type UpcomingRaceWeekend } from '../../../engine';
import { fakeCareer } from '../../testing/fakeCareer';
import { upcomingRaceWeekendOf } from './upcomingRaceCache';

vi.mock('../../../engine');

const fakeGame = (): GameState =>
  ({ schemaVersion: 1, seed: 7, career: fakeCareer() }) as unknown as GameState;

const fakeWeekend = (round: number) => ({ round }) as UpcomingRaceWeekend;

describe('upcomingRaceWeekendOf', () => {
  it("asks the engine for the player's next race weekend", () => {
    const game = fakeGame();
    const upcoming = fakeWeekend(2);
    vi.mocked(upcomingRaceWeekend).mockReturnValue(upcoming);

    expect(upcomingRaceWeekendOf(game)).toBe(upcoming);
    expect(upcomingRaceWeekend).toHaveBeenCalledWith(game);
  });

  it('works out the weekend of one game state once, and again for a new game state', () => {
    const game = fakeGame();
    const before = fakeWeekend(2);
    const after = fakeWeekend(3);
    vi.mocked(upcomingRaceWeekend).mockReturnValueOnce(before).mockReturnValueOnce(after);

    expect(upcomingRaceWeekendOf(game)).toBe(before);
    expect(upcomingRaceWeekendOf(game)).toBe(before);
    expect(upcomingRaceWeekendOf({ ...game })).toBe(after);
    expect(upcomingRaceWeekend).toHaveBeenCalledTimes(2);
  });

  it('keeps that the player is not racing, without asking again', () => {
    const game = fakeGame();
    vi.mocked(upcomingRaceWeekend).mockReturnValue(undefined);

    expect(upcomingRaceWeekendOf(game)).toBeUndefined();
    expect(upcomingRaceWeekendOf(game)).toBeUndefined();
    expect(upcomingRaceWeekend).toHaveBeenCalledTimes(1);
  });
});
