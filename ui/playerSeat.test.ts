import { beforeEach, describe, expect, it, vi } from 'vitest';
import { namesOf } from './names';
import { playerSeat } from './playerSeat';
import { fakeCareer, fakeNames, pastSeason } from './testing/fakeCareer';

vi.mock('./names');

beforeEach(() => {
  vi.mocked(namesOf).mockReturnValue(fakeNames);
});

describe('playerSeat', () => {
  const career = fakeCareer();

  it("names the player's driver and their team this season", () => {
    expect(playerSeat(career)).toEqual({ driverName: 'Driver bea', teamName: 'Team of bea' });
    expect(namesOf).toHaveBeenCalledWith({ world: career.world, season: career.season });
  });

  it('names them from the season asked for', () => {
    playerSeat(career, pastSeason);

    expect(namesOf).toHaveBeenCalledWith({ world: career.world, season: pastSeason });
  });
});
