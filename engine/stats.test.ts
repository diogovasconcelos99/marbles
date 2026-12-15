import { describe, expect, it } from 'vitest';
import type { Entry, RaceResult, Season } from './domain';
import { careerStats, expectedPositions, noDriverStats } from './stats';
import type { PointsSystem, World } from './world';

const points: PointsSystem = { race: [10, 6, 4, 3] };

const car = (driverId: string): Entry => ({
  driverId,
  teamId: driverId === 'ana' || driverId === 'bea' ? 'alpha' : 'beta',
});
const entries = ['ana', 'bea', 'carl', 'dan'].map(car);
/** By default the grid is the finishing order, with retirements at the back. */
const race = (
  classified: string[],
  retired: string[] = [],
  grid: string[] = [...classified, ...retired],
): RaceResult => ({
  circuitId: 'ring',
  grid: grid.map(car),
  classified: classified.map(car),
  retired: retired.map(car),
});
const season = (year: number, results: RaceResult[], rounds = 2): Season => ({
  year,
  calendar: Array<string>(rounds).fill('ring'),
  entries,
  form: { drivers: {}, teams: {} },
  ratings: {
    cars: { alpha: { carRating: 90, reliability: 1 }, beta: { carRating: 80, reliability: 0.9 } },
    race: { ana: 70, bea: 80, carl: 99, dan: 60 },
    qualifying: { ana: 70, bea: 80, carl: 99, dan: 60 },
  },
  results,
});

/*
 * 2026: Ana and Alpha champions. 2027: Carl and Beta champions.
 * 2028: one race into three, so not counted for titles.
 */
const seasons = [
  season(2026, [race(['ana', 'bea', 'carl', 'dan']), race(['ana', 'carl', 'bea'], ['dan'])]),
  season(2027, [race(['carl', 'ana', 'bea', 'dan']), race(['carl', 'bea', 'ana'], ['dan'])]),
  season(2028, [race(['carl', 'dan'], ['ana', 'bea'])], 3),
];
const stats = careerStats(seasons, points);

describe('careerStats on an inconsistent season', () => {
  it('refuses a champion who is not entered, instead of crediting no team', () => {
    /* Results that name a driver missing from the entries, which a valid season never does. */
    const broken = { ...season(2026, [race(['ana'])], 1), entries: entries.slice(1) };

    expect(() => careerStats([broken], points)).toThrow(RangeError);
  });
});

describe('noDriverStats', () => {
  it('has every stat a raced driver has, at zero or empty', () => {
    const stats = noDriverStats('zed');

    expect(stats).toMatchObject({ id: 'zed', seasons: 0, starts: 0, titles: 0, bySeason: [] });
    expect(stats.bestFinish).toBeNull();
    expect(Object.keys(stats).sort()).toEqual(
      Object.keys(careerStats(seasons, points).drivers.get('ana') ?? {}).sort(),
    );
  });
});

describe('careerStats', () => {
  describe('from the grid', () => {
    /* Ana wins from second, then Carl from pole. */
    const qualified = careerStats(
      [
        season(2026, [
          race(['ana', 'bea', 'carl', 'dan'], [], ['bea', 'ana', 'carl', 'dan']),
          race(['carl', 'ana', 'bea'], ['dan'], ['carl', 'dan', 'ana', 'bea']),
        ]),
      ],
      points,
    );

    it('counts poles, front rows, wins from pole and the average grid', () => {
      expect(qualified.drivers.get('ana')).toMatchObject({
        poles: 0,
        frontRows: 1,
        winsFromPole: 0,
        avgGrid: 2.5,
      });
      expect(qualified.drivers.get('bea')).toMatchObject({
        poles: 1,
        frontRows: 1,
        winsFromPole: 0,
        avgGrid: 2.5,
      });
      expect(qualified.drivers.get('carl')).toMatchObject({
        poles: 1,
        frontRows: 1,
        winsFromPole: 1,
        avgGrid: 2,
      });
      expect(qualified.drivers.get('dan')?.bySeason[0]).toMatchObject({ poles: 0, frontRows: 1 });
    });

    it("counts a team's poles", () => {
      expect(qualified.teams.get('alpha')?.poles).toBe(1);
      expect(qualified.teams.get('beta')?.poles).toBe(1);
    });

    it("records the driver's race and qualifying pace each season", () => {
      expect(qualified.drivers.get('carl')?.bySeason[0]).toMatchObject({
        racePace: 99,
        qualifyingPace: 99,
      });
    });

    it('compares teammates in qualifying by who started ahead', () => {
      /* Bea starts ahead of Ana, then Ana ahead of Bea; Carl starts ahead of Dan both times. */
      expect(qualified.drivers.get('ana')?.headToHead).toMatchObject({
        qualifyingAhead: 1,
        qualifyingBehind: 1,
      });
      expect(qualified.drivers.get('carl')?.headToHead).toMatchObject({
        qualifyingAhead: 2,
        qualifyingBehind: 0,
      });
    });
  });

  it('totals a driver across seasons', () => {
    expect(stats.drivers.get('ana')).toMatchObject({
      seasons: 3,
      starts: 5,
      wins: 2,
      podiums: 4,
      pointsFinishes: 4,
      dnfs: 1,
      points: 10 + 10 + 6 + 4,
      titles: 1,
      bestFinish: 1,
      avgFinish: (1 + 1 + 2 + 3) / 4,
      teamIds: ['alpha'],
      longestWinStreak: 2,
    });
  });

  it('counts win streaks across seasons and only completed titles', () => {
    // Carl wins the last two races of 2027 and the first of 2028.
    expect(stats.drivers.get('carl')).toMatchObject({
      titles: 1,
      longestWinStreak: 3,
      mostConsecutiveTitles: 1,
    });
    expect(stats.champions).toEqual([
      { year: 2026, driverId: 'ana', driverTeamId: 'alpha', constructorId: 'alpha' },
      { year: 2027, driverId: 'carl', driverTeamId: 'beta', constructorId: 'beta' },
    ]);
  });

  it('compares teammates only in races both finished, and seasons once complete', () => {
    expect(stats.drivers.get('ana')?.headToHead).toEqual({
      racesAhead: 3,
      racesBehind: 1,
      // Every race counts in qualifying, retirements included: behind Bea only in 2027's second.
      qualifyingAhead: 4,
      qualifyingBehind: 1,
      // 2027 is a points tie that Ana wins on countback (two seconds against one).
      seasonsAhead: 2,
      seasonsBehind: 0,
    });
    // Dan retired twice and finished behind Carl every other time.
    expect(stats.drivers.get('dan')?.headToHead).toEqual({
      racesAhead: 0,
      racesBehind: 3,
      qualifyingAhead: 0,
      qualifyingBehind: 5,
      seasonsAhead: 0,
      seasonsBehind: 2,
    });
  });

  it('keeps a line per season, the current one provisional', () => {
    const lines = stats.drivers.get('carl')?.bySeason ?? [];

    expect(lines.map((l) => [l.year, l.position, l.complete])).toEqual([
      [2026, 3, true],
      [2027, 1, true],
      [2028, 1, false],
    ]);
  });

  it('totals teams, with one-twos and car DNFs', () => {
    expect(stats.teams.get('alpha')).toMatchObject({
      seasons: 3,
      starts: 10,
      wins: 2,
      podiums: 8,
      oneTwos: 1,
      dnfs: 2,
      titles: 1,
    });
    expect(stats.teams.get('beta')).toMatchObject({ wins: 3, oneTwos: 1, dnfs: 2, titles: 1 });
  });

  it('counts back-to-back titles', () => {
    const first = seasons[0] as Season;
    const repeat = careerStats([first, { ...first, year: 2027 }], points);

    expect(repeat.drivers.get('ana')?.mostConsecutiveTitles).toBe(2);
    expect(repeat.teams.get('alpha')?.mostConsecutiveTitles).toBe(2);
  });

  it('is empty without seasons', () => {
    expect(careerStats([], points)).toEqual({
      drivers: new Map(),
      teams: new Map(),
      champions: [],
    });
  });
});

describe('expectedPositions', () => {
  const world = {
    balance: { weights: { car: 0.7, driver: 0.3 } },
  } as unknown as World;

  it("ranks by the season's own car and driver ratings, including season form", () => {
    const formed: Season = {
      ...season(2026, []),
      form: { drivers: { ana: 12 }, teams: { beta: 0 } },
    };

    const { drivers, teams } = expectedPositions(world, formed);

    // Ana 90*.7+82*.3 = 87.6, Bea 87, Carl 85.7, Dan 74.
    expect([...drivers]).toEqual([
      ['ana', 1],
      ['bea', 2],
      ['carl', 3],
      ['dan', 4],
    ]);
    expect(teams.get('alpha')).toBe(1);
  });
});

describe('season ratings in the stats', () => {
  it('gives each season line the ratings it was raced with', () => {
    expect(stats.drivers.get('carl')?.bySeason[0]?.racePace).toBe(99);
    expect(stats.teams.get('beta')?.bySeason[0]).toMatchObject({
      driverIds: ['carl', 'dan'],
      carRating: 80,
      reliability: 0.9,
    });
  });
});
