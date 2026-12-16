import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ageIn, careerSeason, type Season } from '../../../engine';
import { carRankIn } from '../../shared/carRank';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';
import { currentSeason, fakeCareer, fakeNames, pastSeason } from '../../testing/fakeCareer';
import { fakeCareerStats, fakeDriverSeason, fakeDriverStats } from '../../testing/fakeStats';
import { transfersView } from './transfersView';

vi.mock('../../../engine');
vi.mock('../../shared/carRank');
vi.mock('../../shared/names');
vi.mock('../../shared/statsCache');

/* Car ratings that differ by season and team, so the test shows where each one came from. */
const withCars = (season: Season, year: number, alpha: number, beta: number): Season => ({
  ...season,
  year,
  ratings: {
    ...season.ratings,
    cars: {
      alpha: { carRating: alpha, reliability: 0.9 },
      beta: { carRating: beta, reliability: 0.9 },
    },
  },
});
const seasons: Record<number, Season> = {
  2025: withCars(pastSeason, 2025, 85, 95),
  2026: withCars(pastSeason, 2026, 86, 96),
  2027: withCars(currentSeason, 2027, 87, 97),
};

/* An obviously fake rank: the rating's last digit. */
const fakeRank = (_season: Season | undefined, carRating: number) => carRating % 10;

/*
 * Ana stays at Alpha. Bea, the player, moves Alpha -> Beta in 2027. Carl moves Beta -> Alpha in
 * 2026, then comes back to Beta in 2027. Dan raced Alpha in 2025, sat 2026 out, and joins Beta.
 */
beforeEach(() => {
  vi.mocked(namesOf).mockReturnValue(fakeNames);
  vi.mocked(careerSeason).mockImplementation((_career, year) => seasons[year]);
  vi.mocked(carRankIn).mockImplementation(fakeRank);
  /* An obviously fake age, so the test shows the view takes it from the engine. */
  vi.mocked(ageIn).mockImplementation((_driver, year) => year - 2000);
  vi.mocked(statsOf).mockReturnValue(
    fakeCareerStats({
      drivers: [
        fakeDriverStats('ana', {
          bySeason: [
            fakeDriverSeason({ year: 2026, teamId: 'alpha' }),
            fakeDriverSeason({ year: 2027, teamId: 'alpha' }),
          ],
        }),
        fakeDriverStats('bea', {
          bySeason: [
            fakeDriverSeason({ year: 2026, teamId: 'alpha' }),
            fakeDriverSeason({ year: 2027, teamId: 'beta' }),
          ],
        }),
        fakeDriverStats('carl', {
          titles: 2,
          bySeason: [
            fakeDriverSeason({ year: 2025, teamId: 'beta' }),
            fakeDriverSeason({ year: 2026, teamId: 'alpha' }),
            fakeDriverSeason({ year: 2027, teamId: 'beta' }),
          ],
        }),
        fakeDriverStats('dan', {
          bySeason: [
            fakeDriverSeason({ year: 2025, teamId: 'alpha' }),
            fakeDriverSeason({ year: 2027, teamId: 'beta' }),
          ],
        }),
      ],
    }),
  );
});

describe('transfersView', () => {
  it('lists every team change, newest season first, ties by name', () => {
    expect(transfersView(fakeCareer()).map((row) => [row.year, row.driverId])).toEqual([
      [2027, 'bea'],
      [2027, 'carl'],
      [2027, 'dan'],
      [2026, 'carl'],
    ]);
  });

  it('describes a move with both teams, both car ranks and the player', () => {
    expect(transfersView(fakeCareer())[0]).toEqual({
      driverId: 'bea',
      name: 'Bea',
      nationality: 'United Kingdom',
      year: 2027,
      age: 27,
      titles: 0,
      fromTeamId: 'alpha',
      fromTeamName: 'Team alpha',
      fromYear: 2026,
      seasonsOut: 0,
      toTeamId: 'beta',
      toTeamName: 'Team beta',
      fromCarRating: 86,
      fromCarRank: 6,
      toCarRating: 97,
      toCarRank: 7,
      isPlayer: true,
    });
  });

  it('counts the seasons sat out between the two teams', () => {
    expect(transfersView(fakeCareer()).find((row) => row.driverId === 'dan')).toMatchObject({
      fromTeamId: 'alpha',
      fromYear: 2025,
      seasonsOut: 1,
      fromCarRating: 85,
      fromCarRank: 5,
      isPlayer: false,
    });
  });

  it("ranks each car among its own season's cars", () => {
    transfersView(fakeCareer());

    expect(carRankIn).toHaveBeenCalledWith(seasons[2026], 86);
    expect(carRankIn).toHaveBeenCalledWith(seasons[2027], 97);
  });

  it('carries the career titles for the champion marker', () => {
    expect(
      transfersView(fakeCareer())
        .filter((row) => row.driverId === 'carl')
        .map((row) => row.titles),
    ).toEqual([2, 2]);
  });

  it('lists nothing for drivers who never changed team or never raced', () => {
    vi.mocked(statsOf).mockReturnValue(fakeCareerStats({}));

    expect(transfersView(fakeCareer())).toEqual([]);
  });
});
