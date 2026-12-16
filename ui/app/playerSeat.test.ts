import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isActive, isSeasonComplete } from '../../engine';
import { namesOf } from '../shared/names';
import { stubById } from '../testing/engineStubs';
import { fakeCareer, fakeNames, fakeWorld, pastSeason } from '../testing/fakeCareer';
import { playerSeat } from './playerSeat';

vi.mock('../../engine');
vi.mock('../shared/names');

beforeEach(() => {
  stubById();
  vi.mocked(namesOf).mockReturnValue(fakeNames);
  vi.mocked(isActive).mockImplementation((driver) => driver.retiredAfter === undefined);
  vi.mocked(isSeasonComplete).mockReturnValue(false);
});

/** The fake career with the player's driver retired after `year`. */
const retiredAfter = (year: number) =>
  fakeCareer({
    world: {
      ...fakeWorld,
      drivers: fakeWorld.drivers.map((driver) =>
        driver.id === 'bea'
          ? { ...driver, retiredAfter: year, retirementReason: 'voluntary' as const }
          : driver,
      ),
    },
  });

describe('playerSeat', () => {
  const career = fakeCareer();

  it("names the player's driver and their team this season", () => {
    expect(playerSeat(career)).toEqual({
      driverName: 'Driver bea',
      teamName: 'Team of bea',
      retiredAfter: null,
      canRetire: false,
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

  it('gives the season the player retired after, for that season and later ones only', () => {
    expect(playerSeat(retiredAfter(2026)).retiredAfter).toBe(2026);
    expect(playerSeat(retiredAfter(2026), pastSeason).retiredAfter).toBe(2026);
    expect(playerSeat(retiredAfter(2027)).retiredAfter).toBe(2027);
    expect(playerSeat(retiredAfter(2027), pastSeason).retiredAfter).toBeNull();
  });

  it('lets the player retire only in the current season, once it is complete', () => {
    vi.mocked(isSeasonComplete).mockImplementation((season) => season === career.season);

    expect(playerSeat(career).canRetire).toBe(true);
    expect(playerSeat(career, pastSeason).canRetire).toBe(false);
    expect(isSeasonComplete).toHaveBeenCalledWith(career.season);
  });

  it('does not let a retired player retire again', () => {
    vi.mocked(isSeasonComplete).mockReturnValue(true);

    expect(playerSeat(retiredAfter(2027)).canRetire).toBe(false);
  });

  it('does not let the player retire mid-season', () => {
    expect(playerSeat(career).canRetire).toBe(false);
  });
});
