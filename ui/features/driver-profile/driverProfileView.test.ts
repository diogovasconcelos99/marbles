import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ageIn,
  careerSeasons,
  careerStartYear,
  driversOfTeam,
  isProspect,
  isRookieIn,
  noDriverStats,
  rankAmong,
  teamOfDriver,
} from '../../../engine';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';
import { stubById } from '../../testing/engineStubs';
import {
  currentSeason,
  fakeCareer,
  fakeNames,
  fakeWorld,
  pastSeason,
} from '../../testing/fakeCareer';
import { fakeCareerStats, fakeDriverSeason, fakeDriverStats } from '../../testing/fakeStats';
import { driverProfileView } from './driverProfileView';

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
describe('driverProfileView', () => {
  const headToHead = {
    racesAhead: 3,
    racesBehind: 2,
    qualifyingAhead: 4,
    qualifyingBehind: 1,
    seasonsAhead: 1,
    seasonsBehind: 0,
  };
  const bea = fakeDriverStats('bea', {
    seasons: 2,
    titles: 1,
    starts: 5,
    wins: 1,
    podiums: 3,
    pointsFinishes: 4,
    dnfs: 2,
    points: 40,
    bestFinish: 1,
    avgFinish: 2.2,
    poles: 2,
    frontRows: 3,
    winsFromPole: 1,
    avgGrid: 2.4,
    longestWinStreak: 1,
    teamIds: ['alpha'],
    headToHead,
    bySeason: [
      fakeDriverSeason({
        year: 2026,
        teamId: 'alpha',
        racePace: 84.6,
        qualifyingPace: 83.7,
        position: 2,
        points: 30,
        wins: 1,
        podiums: 2,
        dnfs: 1,
        poles: 1,
        headToHead: { ...headToHead, racesAhead: 2, racesBehind: 1 },
      }),
      fakeDriverSeason({
        year: 2027,
        teamId: 'alpha',
        racePace: 85,
        qualifyingPace: 84,
        position: 3,
        points: 10,
        podiums: 1,
        dnfs: 1,
        poles: 1,
        headToHead: {
          ...headToHead,
          racesAhead: 1,
          racesBehind: 1,
          qualifyingAhead: 0,
          qualifyingBehind: 2,
        },
        complete: false,
      }),
    ],
  });

  beforeEach(() => {
    vi.mocked(statsOf).mockReturnValue(fakeCareerStats({ drivers: [bea] }));
    vi.mocked(isRookieIn).mockReturnValue(false);
  });

  it('describes the driver now, from the current season and the engine', () => {
    expect(driverProfileView(career, 'bea')).toMatchObject({
      driverId: 'bea',
      name: 'Driver bea',
      teamId: 'alpha',
      teamName: 'Team of bea',
      isPlayer: true,
      nationality: 'United Kingdom',
      retiredAfter: null,
      retirementReason: null,
      prospect: false,
      debutYear: 2020,
      prospectSince: null,
      rookie: false,
      titleYears: [],
      age: 27,
      birthYear: 1995,
      racePace: 85,
      qualifyingPace: 84,
      headToHead,
    });
    expect(teamOfDriver).toHaveBeenCalledWith(currentSeason, 'bea');
  });

  it('marks retirement, the rookie season and every title year', () => {
    const retiredBea = {
      ...fakeWorld,
      drivers: fakeWorld.drivers.map((d) =>
        d.id === 'bea' ? { ...d, retiredAfter: 2026, retirementReason: 'seatless' as const } : d,
      ),
    };
    vi.mocked(isRookieIn).mockReturnValue(true);
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({
        drivers: [bea],
        champions: [
          { year: 2024, driverId: 'bea', driverTeamId: 'alpha', constructorId: 'alpha' },
          { year: 2025, driverId: 'carl', driverTeamId: 'beta', constructorId: 'beta' },
          { year: 2026, driverId: 'bea', driverTeamId: 'alpha', constructorId: 'alpha' },
        ],
      }),
    );

    expect(driverProfileView({ ...career, world: retiredBea }, 'bea')).toMatchObject({
      retiredAfter: 2026,
      retirementReason: 'seatless',
      rookie: true,
      titleYears: [2024, 2026],
    });
    expect(isRookieIn).toHaveBeenCalledWith(expect.objectContaining({ id: 'bea' }), 2027);
  });

  it('writes the career totals in display order', () => {
    expect(driverProfileView(career, 'bea')?.totals).toEqual([
      ['Seasons', '2'],
      ['Titles', '1'],
      ['Starts', '5'],
      ['Wins', '1'],
      ['Podiums', '3'],
      ['Points finishes', '4'],
      ['DNFs', '2'],
      ['Points', '40'],
      ['Win rate', '20.0%'],
      ['Poles', '2'],
      ['Front rows', '3'],
      ['Wins from pole', '1 of 2 (50.0%)'],
      ['Average grid', '2.4'],
      ['Best finish', 'P1'],
      ['Average finish', '2.2'],
      ['Longest win streak', '1'],
      ['Teams', 'Team alpha'],
    ]);
  });

  it('gives a line per season, with the teammates of that season', () => {
    expect(driverProfileView(career, 'bea')?.seasons).toEqual([
      {
        kind: 'raced',
        year: 2026,
        age: 26,
        teamId: 'alpha',
        teamName: 'Team alpha',
        carRating: 90,
        carRank: 1,
        racePace: 84.6,
        qualifyingPace: 83.7,
        position: 2,
        points: 30,
        wins: 1,
        podiums: 2,
        dnfs: 1,
        poles: 1,
        teammates: [{ driverId: 'ana', name: 'Driver ana' }],
        raceHeadToHead: '2 - 1',
        qualifyingHeadToHead: '4 - 1',
        complete: true,
      },
      {
        kind: 'raced',
        year: 2027,
        age: 27,
        teamId: 'alpha',
        teamName: 'Team alpha',
        carRating: 90,
        carRank: 1,
        racePace: 85,
        qualifyingPace: 84,
        position: 3,
        points: 10,
        wins: 0,
        podiums: 1,
        dnfs: 1,
        poles: 1,
        teammates: [{ driverId: 'ana', name: 'Driver ana' }],
        raceHeadToHead: '1 - 1',
        qualifyingHeadToHead: '0 - 2',
        complete: false,
      },
    ]);
    expect(driversOfTeam).toHaveBeenCalledWith(pastSeason, 'alpha');
    expect(driversOfTeam).toHaveBeenCalledWith(currentSeason, 'alpha');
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
        drivers: [
          fakeDriverStats('dan', {
            bySeason: [
              fakeDriverSeason({ year: 2026, teamId: 'beta' }),
              fakeDriverSeason({ year: 2027, teamId: 'beta' }),
            ],
          }),
        ],
      }),
    );

    const cars = driverProfileView(fakeCareer({ season: tiedSeason }), 'dan')?.seasons.map(
      (line) => (line.kind === 'raced' ? [line.carRating, line.carRank] : null),
    );

    expect(cars).toEqual([
      [80, 2],
      [87, 2],
    ]);
    expect(rankAmong).toHaveBeenCalledWith(80, [90, 80]);
    expect(rankAmong).toHaveBeenCalledWith(87, [87, 87, 89]);
  });

  it('shows no rates for a driver without starts or poles', () => {
    vi.mocked(statsOf).mockReturnValue(fakeCareerStats({ drivers: [fakeDriverStats('dan')] }));
    const totals = Object.fromEntries(driverProfileView(career, 'dan')?.totals ?? []);

    expect(totals).toMatchObject({
      'Win rate': '-',
      'Wins from pole': '-',
      'Average grid': '-',
      'Best finish': '-',
    });
  });

  it('is null for a driver not in the world, even with stats', () => {
    vi.mocked(statsOf).mockReturnValue(fakeCareerStats({ drivers: [fakeDriverStats('zed')] }));

    expect(driverProfileView(career, 'zed')).toBeNull();
  });

  describe('off the grid', () => {
    /* Dan sits this season out: he is entered in neither its ratings nor the stats. */
    const offGrid = fakeCareer({
      season: { ...currentSeason, ratings: { ...currentSeason.ratings, race: {}, qualifying: {} } },
    });

    it("gives a driver who has not raced the engine's empty stats", () => {
      vi.mocked(isProspect).mockReturnValue(true);
      const profile = driverProfileView(offGrid, 'dan');

      expect(noDriverStats).toHaveBeenCalledWith('dan');
      expect(isProspect).toHaveBeenCalledWith(expect.objectContaining({ id: 'dan' }));
      expect(profile).toMatchObject({ prospect: true });
      expect(Object.fromEntries(profile?.totals ?? [])).toMatchObject({ Seasons: '0' });
    });

    it('lists every career season without a seat, from the first to the current one', () => {
      expect(driverProfileView(offGrid, 'dan')?.seasons).toEqual([
        { kind: 'seatless', year: 2026, age: 26, racePace: null, qualifyingPace: null },
        { kind: 'seatless', year: 2027, age: 27, racePace: null, qualifyingPace: null },
      ]);
    });

    it('gives each season without a seat the paces that season recorded, if it has any', () => {
      const recorded = {
        ...pastSeason,
        ratings: { ...pastSeason.ratings, freeAgents: { dan: { race: 79.4, qualifying: 81.2 } } },
      };
      /* The current season stands for an old save's season, started before paces were recorded. */
      vi.mocked(careerSeasons).mockReturnValue([recorded, currentSeason]);

      expect(driverProfileView(offGrid, 'dan')?.seasons).toEqual([
        { kind: 'seatless', year: 2026, age: 26, racePace: 79.4, qualifyingPace: 81.2 },
        { kind: 'seatless', year: 2027, age: 27, racePace: null, qualifyingPace: null },
      ]);
    });

    it('starts a generated driver at the season they joined the pool for', () => {
      const generated = fakeCareer({
        ...offGrid,
        world: {
          ...fakeWorld,
          drivers: fakeWorld.drivers.map((d) =>
            d.id === 'dan' ? { ...d, debutYear: undefined, prospectSince: 2027 } : d,
          ),
        },
      });

      expect(driverProfileView(generated, 'dan')?.seasons).toEqual([
        { kind: 'seatless', year: 2027, age: 27, racePace: null, qualifyingPace: null },
      ]);
    });

    it('ends at the season a driver retired after, around the seasons they raced', () => {
      vi.mocked(statsOf).mockReturnValue(
        fakeCareerStats({
          drivers: [fakeDriverStats('dan', { bySeason: [fakeDriverSeason({ year: 2026 })] })],
        }),
      );
      const retired = fakeCareer({
        ...offGrid,
        world: {
          ...fakeWorld,
          drivers: fakeWorld.drivers.map((d) =>
            d.id === 'dan' ? { ...d, retiredAfter: 2026, retirementReason: 'age' as const } : d,
          ),
        },
      });

      expect(driverProfileView(retired, 'dan')?.seasons.map((line) => line.kind)).toEqual([
        'raced',
      ]);
    });

    it("shows a free agent's pace as the season recorded it, not the world's", () => {
      const recorded = fakeCareer({
        season: {
          ...offGrid.season,
          ratings: {
            ...offGrid.season.ratings,
            freeAgents: { dan: { race: 79.4, qualifying: 81.2 } },
          },
        },
      });

      expect(driverProfileView(recorded, 'dan')).toMatchObject({
        racePace: 79.4,
        qualifyingPace: 81.2,
      });
    });

    it('shows no pace for a driver the season recorded neither on the grid nor as a free agent', () => {
      expect(driverProfileView(offGrid, 'dan')).toMatchObject({
        racePace: null,
        qualifyingPace: null,
      });
    });
  });
});
