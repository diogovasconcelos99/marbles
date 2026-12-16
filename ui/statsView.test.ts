import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ageIn,
  careerSeasons,
  careerStartYear,
  driversOfTeam,
  expectedPositions,
  isProspect,
  isRookieIn,
  noDriverStats,
  rankAmong,
  teamOfDriver,
} from '../engine';
import { namesOf } from './names';
import { statsOf } from './statsCache';
import {
  driverProfileView,
  historyView,
  recordsView,
  RECORD_ROWS,
  teamProfileView,
} from './statsView';
import { currentSeason, fakeCareer, fakeNames, fakeWorld, pastSeason } from './testing/fakeCareer';
import {
  fakeCareerStats,
  fakeDriverSeason,
  fakeDriverStats,
  fakeTeamSeason,
  fakeTeamStats,
} from './testing/fakeStats';
import { stubById } from './testing/engineStubs';

vi.mock('../engine');
vi.mock('./names');
vi.mock('./statsCache');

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

describe('historyView', () => {
  it('lists the champions newest first, marking the player', () => {
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({
        champions: [
          { year: 2025, driverId: 'carl', driverTeamId: 'beta', constructorId: 'beta' },
          { year: 2026, driverId: 'bea', driverTeamId: 'alpha', constructorId: 'beta' },
        ],
      }),
    );

    expect(historyView(career)).toEqual([
      {
        year: 2026,
        driverId: 'bea',
        driverName: 'Driver bea',
        driverTeamId: 'alpha',
        driverTeamName: 'Team alpha',
        constructorId: 'beta',
        constructorName: 'Team beta',
        isPlayer: true,
      },
      {
        year: 2025,
        driverId: 'carl',
        driverName: 'Driver carl',
        driverTeamId: 'beta',
        driverTeamName: 'Team beta',
        constructorId: 'beta',
        constructorName: 'Team beta',
        isPlayer: false,
      },
    ]);
  });

  it('is empty without champions', () => {
    expect(historyView(career)).toEqual([]);
  });
});

describe('recordsView', () => {
  const byTitle = (title: string) => recordsView(career).find((t) => t.title === title);

  it('has a table for every record, in display order', () => {
    expect(recordsView(career).map((t) => [t.title, t.kind])).toEqual([
      ["Drivers' titles", 'driver'],
      ['Wins', 'driver'],
      ['Poles', 'driver'],
      ['Wins from pole', 'driver'],
      ['Podiums', 'driver'],
      ['Points', 'driver'],
      ['Consecutive wins', 'driver'],
      ['Consecutive titles', 'driver'],
      ["Constructors' titles", 'team'],
      ['Team wins', 'team'],
      ['Team poles', 'team'],
      ['One-twos', 'team'],
    ]);
  });

  it('ranks highest first, names breaking ties, leaving out zeros, marking the player', () => {
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({
        drivers: [
          fakeDriverStats('ana', { poles: 1 }),
          fakeDriverStats('carl', { poles: 4 }),
          fakeDriverStats('bea', { poles: 4 }),
          fakeDriverStats('dan', { poles: 0 }),
        ],
      }),
    );

    expect(byTitle('Poles')?.rows).toEqual([
      { id: 'bea', name: 'Driver bea', value: 4, isPlayer: true },
      { id: 'carl', name: 'Driver carl', value: 4, isPlayer: false },
      { id: 'ana', name: 'Driver ana', value: 1, isPlayer: false },
    ]);
  });

  it(`keeps at most ${RECORD_ROWS} rows`, () => {
    const drivers = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, index) =>
      fakeDriverStats(id, { wins: index + 1 }),
    );
    vi.mocked(statsOf).mockReturnValue(fakeCareerStats({ drivers }));

    expect(byTitle('Wins')?.rows.map((row) => [row.id, row.value])).toEqual([
      ['f', 6],
      ['e', 5],
      ['d', 4],
      ['c', 3],
      ['b', 2],
    ]);
  });

  it('marks every team the player has driven for, and only those', () => {
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({
        drivers: [fakeDriverStats('bea', { teamIds: ['alpha', 'gamma'] })],
        teams: [
          fakeTeamStats('alpha', { poles: 3 }),
          fakeTeamStats('beta', { poles: 2 }),
          fakeTeamStats('gamma', { poles: 1 }),
        ],
      }),
    );

    expect(byTitle('Team poles')?.rows).toEqual([
      { id: 'alpha', name: 'Team alpha', value: 3, isPlayer: true },
      { id: 'beta', name: 'Team beta', value: 2, isPlayer: false },
      { id: 'gamma', name: 'Team gamma', value: 1, isPlayer: true },
    ]);
  });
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
