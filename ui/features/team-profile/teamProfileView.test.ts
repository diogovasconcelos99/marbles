import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ageIn,
  careerSeasons,
  careerStartYear,
  driversOfTeam,
  expectedPositions,
  isProspect,
  noDriverStats,
  rankAmong,
  teamOfDriver,
} from '../../../engine';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';
import { stubById } from '../../testing/engineStubs';
import { currentSeason, fakeCareer, fakeNames, pastSeason } from '../../testing/fakeCareer';
import {
  fakeCareerStats,
  fakeDriverStats,
  fakeTeamSeason,
  fakeTeamStats,
} from '../../testing/fakeStats';
import { teamProfileView } from './teamProfileView';

vi.mock('../../../engine');
vi.mock('../../shared/names');
vi.mock('../../shared/statsCache');

const career = fakeCareer();
const teams: Record<string, string> = { ana: 'alpha', bea: 'alpha', carl: 'beta', dan: 'beta' };
const lineUps: Record<string, string[]> = { alpha: ['ana', 'bea'], beta: ['carl', 'dan'] };
/* The rank the engine gives each car rating in these tests. */
const carRanks: Record<number, number> = { 80: 2, 87: 2, 88: 2, 90: 1 };

beforeEach(() => {
  stubById();
  /* The career starts with the first season careerSeasons gives, as the engine's does. */
  vi.mocked(careerStartYear).mockImplementation(
    (career) => vi.mocked(careerSeasons)(career)[0]?.year ?? career.season.year,
  );
  vi.mocked(namesOf).mockReturnValue(fakeNames);
  vi.mocked(careerSeasons).mockReturnValue([pastSeason, currentSeason]);
  vi.mocked(teamOfDriver).mockImplementation((_season, driverId) => teams[driverId]);
  vi.mocked(driversOfTeam).mockImplementation((_season, teamId) => lineUps[teamId] ?? []);
  /* An obviously fake age, so the test shows the view takes it from the engine. */
  vi.mocked(ageIn).mockImplementation((_driver, year) => year - 2000);
  vi.mocked(statsOf).mockReturnValue(fakeCareerStats({}));
  vi.mocked(isProspect).mockReturnValue(false);
  vi.mocked(noDriverStats).mockImplementation((id) => fakeDriverStats(id));
  vi.mocked(rankAmong).mockImplementation((carRating) => carRanks[carRating] ?? 0);
});
describe('teamProfileView', () => {
  const alpha = fakeTeamStats('alpha', {
    seasons: 2,
    titles: 1,
    starts: 9,
    wins: 2,
    poles: 3,
    podiums: 5,
    oneTwos: 1,
    dnfs: 2,
    points: 70,
    bySeason: [
      fakeTeamSeason({
        year: 2026,
        driverIds: ['ana', 'bea'],
        position: 1,
        points: 50,
        wins: 2,
        podiums: 4,
        oneTwos: 1,
        dnfs: 1,
        poles: 2,
        carRating: 88,
        reliability: 0.88,
      }),
      fakeTeamSeason({
        year: 2027,
        driverIds: ['ana', 'bea'],
        position: 2,
        points: 20,
        podiums: 1,
        dnfs: 1,
        poles: 1,
        carRating: 90,
        reliability: 0.9,
        complete: false,
      }),
    ],
  });

  beforeEach(() => {
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({
        teams: [alpha],
        champions: [{ year: 2026, driverId: 'ana', driverTeamId: 'alpha', constructorId: 'alpha' }],
      }),
    );
    vi.mocked(expectedPositions).mockImplementation((_world, season) => ({
      drivers: new Map(),
      teams: new Map([['alpha', season.year === 2026 ? 2 : 1]]),
    }));
  });

  it("names the team, this season's drivers and whether it is the player's", () => {
    expect(teamProfileView(career, 'alpha')).toMatchObject({
      teamId: 'alpha',
      name: 'Team alpha',
      isPlayerTeam: true,
      drivers: [
        { driverId: 'ana', name: 'Driver ana' },
        { driverId: 'bea', name: 'Driver bea' },
      ],
    });
  });

  it("shows this season with the car's current ratings", () => {
    expect(teamProfileView(career, 'alpha')?.info).toEqual([
      ['Season', '2027'],
      ['Position', 'P2 (running)'],
      ['Points', '20'],
      ['Car rating (debug)', '90.0'],
      ['Reliability (debug)', '90%'],
    ]);
  });

  it('totals the career, with the best final position and the titles of its drivers', () => {
    expect(teamProfileView(career, 'alpha')?.totals).toEqual([
      ['Seasons', '2'],
      ["Constructors' titles", '1'],
      ["Drivers' titles", '1'],
      ['Best position', 'P1'],
      ['Starts', '9'],
      ['Wins', '2'],
      ['Poles', '3'],
      ['Podiums', '5'],
      ['One-twos', '1'],
      ['DNFs', '2'],
      ['Points', '70'],
    ]);
  });

  it('gives a line per season with that season ratings and expected position', () => {
    expect(teamProfileView(career, 'alpha')?.seasons).toEqual([
      {
        year: 2026,
        drivers: [
          { driverId: 'ana', name: 'Driver ana' },
          { driverId: 'bea', name: 'Driver bea' },
        ],
        position: 1,
        points: 50,
        wins: 2,
        podiums: 4,
        oneTwos: 1,
        dnfs: 1,
        poles: 2,
        carRating: 88,
        carRank: 2,
        reliability: 0.88,
        expected: 2,
        complete: true,
      },
      {
        year: 2027,
        drivers: [
          { driverId: 'ana', name: 'Driver ana' },
          { driverId: 'bea', name: 'Driver bea' },
        ],
        position: 2,
        points: 20,
        wins: 0,
        podiums: 1,
        oneTwos: 0,
        dnfs: 1,
        poles: 1,
        carRating: 90,
        carRank: 1,
        reliability: 0.9,
        expected: 1,
        complete: false,
      },
    ]);
    expect(expectedPositions).toHaveBeenCalledWith(career.world, pastSeason);
    expect(expectedPositions).toHaveBeenCalledWith(career.world, currentSeason);
  });

  it("ranks each season's car among that season's cars", () => {
    const tiedSeason = {
      ...currentSeason,
      ratings: {
        ...currentSeason.ratings,
        cars: {
          alpha: { carRating: 87, reliability: 0.9 },
          beta: { carRating: 87, reliability: 0.85 },
          gamma: { carRating: 89, reliability: 0.8 },
        },
      },
    };
    vi.mocked(careerSeasons).mockReturnValue([pastSeason, tiedSeason]);
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({
        teams: [
          fakeTeamStats('beta', {
            bySeason: [
              fakeTeamSeason({ year: 2026, carRating: 80 }),
              fakeTeamSeason({ year: 2027, carRating: 87 }),
            ],
          }),
        ],
      }),
    );

    const cars = teamProfileView(fakeCareer({ season: tiedSeason }), 'beta')?.seasons.map(
      (line) => [line.carRating, line.carRank],
    );

    expect(cars).toEqual([
      [80, 2],
      [87, 2],
    ]);
    expect(rankAmong).toHaveBeenCalledWith(80, [90, 80]);
    expect(rankAmong).toHaveBeenCalledWith(87, [87, 87, 89]);
  });

  it('has no drivers or season info for a team not entered this season', () => {
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({ teams: [{ ...alpha, bySeason: alpha.bySeason.slice(0, 1) }] }),
    );

    expect(teamProfileView(career, 'alpha')).toMatchObject({ drivers: [], info: [] });
  });

  it('is null for a team without stats', () => {
    expect(teamProfileView(career, 'beta')).toBeNull();
  });
});
