import { beforeEach, describe, expect, it, vi } from 'vitest';
import { namesOf } from './names';
import { playerSeat } from './playerSeat';
import { fakeCareer, fakeNames, fakeWorld, pastSeason } from './testing/fakeCareer';

vi.mock('./names');

beforeEach(() => {
  vi.mocked(namesOf).mockReturnValue(fakeNames);
});

describe('playerSeat', () => {
  const career = fakeCareer();

  it("names the player's driver and their team this season", () => {
    expect(playerSeat(career)).toEqual({
      driverName: 'Driver bea',
      teamName: 'Team of bea',
      retiredAfter: null,
    });
    expect(namesOf).toHaveBeenCalledWith({ world: career.world, season: career.season });
  });

  it('names them from the season asked for', () => {
    playerSeat(career, pastSeason);

    expect(namesOf).toHaveBeenCalledWith({ world: career.world, season: pastSeason });
  });

  it('gives no team when the player has no seat that season', () => {
    vi.mocked(namesOf).mockReturnValue({ ...fakeNames, teamOfDriver: () => '' });

    expect(playerSeat(career).teamName).toBeNull();
  });

  it('gives the last season raced only for seasons after the player retired', () => {
    const retired = fakeCareer({
      world: {
        ...fakeWorld,
        drivers: fakeWorld.drivers.map((driver) =>
          driver.id === 'bea'
            ? { ...driver, retiredAfter: 2026, retirementReason: 'age' as const }
            : driver,
        ),
      },
    });

    expect(playerSeat(retired).retiredAfter).toBe(2026);
    expect(playerSeat(retired, pastSeason).retiredAfter).toBeNull();
  });
});
