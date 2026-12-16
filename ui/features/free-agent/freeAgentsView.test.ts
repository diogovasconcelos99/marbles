import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ageIn, freeAgentsOf, type Driver } from '../../../engine';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';
import { fakeCareer, fakeNames } from '../../testing/fakeCareer';
import { fakeCareerStats, fakeDriverStats } from '../../testing/fakeStats';
import { freeAgentsView } from './freeAgentsView';

vi.mock('../../../engine');
vi.mock('../../shared/names');
vi.mock('../../shared/statsCache');

const career = fakeCareer();

const veteran: Driver = {
  id: 'vic',
  name: 'Vic',
  nationality: 'France',
  birthYear: 1990,
  debutYear: 2015,
  racePace: 84,
  qualifyingPace: 83,
};
const prospect: Driver = {
  id: 'pia',
  name: 'Pia',
  nationality: 'Brazil',
  birthYear: 2008,
  prospectSince: 2027,
  racePace: 76,
  qualifyingPace: 78,
};

beforeEach(() => {
  vi.mocked(namesOf).mockReturnValue(fakeNames);
  /* An obviously fake age, so the test shows the view takes it from the engine. */
  vi.mocked(ageIn).mockImplementation((_driver, year) => year - 2000);
  vi.mocked(statsOf).mockReturnValue(
    fakeCareerStats({ drivers: [fakeDriverStats('vic', { titles: 2 })] }),
  );
  vi.mocked(freeAgentsOf).mockReturnValue([
    {
      driver: veteran,
      lastSeason: 2026,
      lastTeamId: 'beta',
      ratedPace: 83.5,
      seatlessWintersLeft: 2,
    },
    {
      driver: prospect,
      lastSeason: undefined,
      lastTeamId: undefined,
      ratedPace: 81.2,
      seatlessWintersLeft: 3,
    },
  ]);
});

describe('freeAgentsView', () => {
  it("lists the engine's free agents in its order, for the current season", () => {
    const view = freeAgentsView(career);

    expect(freeAgentsOf).toHaveBeenCalledWith(career);
    expect(view.year).toBe(2027);
    expect(view.rows.map((row) => row.driverId)).toEqual(['vic', 'pia']);
  });

  it('marks the player when their driver is in the pool', () => {
    const asPia = { ...career, playerDriverId: 'pia' };

    expect(freeAgentsView(asPia).rows.map((row) => [row.driverId, row.isPlayer])).toEqual([
      ['vic', false],
      ['pia', true],
    ]);
  });

  it('describes a driver who sat the season out', () => {
    expect(freeAgentsView(career).rows[0]).toEqual({
      driverId: 'vic',
      name: 'Vic',
      nationality: 'France',
      age: 27,
      titles: 2,
      racePace: 84,
      qualifyingPace: 83,
      ratedPace: 83.5,
      lastSeason: 2026,
      lastTeamId: 'beta',
      lastTeamName: 'Team beta',
      prospectSince: null,
      seatlessWintersLeft: 2,
      isPlayer: false,
    });
    expect(ageIn).toHaveBeenCalledWith(veteran, 2027);
  });

  it('describes a prospect who has never raced', () => {
    expect(freeAgentsView(career).rows[1]).toMatchObject({
      titles: 0,
      lastSeason: null,
      lastTeamId: null,
      lastTeamName: '',
      prospectSince: 2027,
      seatlessWintersLeft: 3,
    });
  });
});
