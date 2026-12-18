import { describe, expect, it, vi } from 'vitest';
import type { Entry, PointsSystem, RaceResult } from '../racing';
import { carAndDriverPace, constructorStandings, driverStandings, type Standing } from '../racing';
import type { Season } from '../season';
import type { World } from '../world';
import { careerStats, expectedPositions, noDriverStats, runningCareerStats } from './stats';

/*
 * The standings and the race model are mocked: these tests cover what the stats count from the
 * results and how they total them, not how points, countback or pace are worked out
 * (standings.test.ts and pace.test.ts do that). The season lookups stay real, as they only read
 * the entries.
 */
vi.mock('../racing/standings');
vi.mock('../racing/pace');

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
  form: { drivers: {} },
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

const row = (id: string, position: number, points: number): Standing => ({
  id,
  position,
  points,
  finishes: [],
});
/* The tables the standings give for each season of these tests, as the points table would. */
const driverTables: Record<number, Standing[]> = {
  2026: [row('ana', 1, 20), row('bea', 2, 10), row('carl', 3, 10), row('dan', 4, 3)],
  /* A points tie between Ana and Bea, which the standings settle in Ana's favour. */
  2027: [row('carl', 1, 20), row('ana', 2, 10), row('bea', 3, 10), row('dan', 4, 3)],
  2028: [row('carl', 1, 10), row('dan', 2, 6), row('ana', 3, 0), row('bea', 4, 0)],
};
const teamTables: Record<number, Standing[]> = {
  2026: [row('alpha', 1, 30), row('beta', 2, 13)],
  2027: [row('beta', 1, 23), row('alpha', 2, 20)],
  2028: [row('beta', 1, 16), row('alpha', 2, 0)],
};
/* The standings see only a season's entries and results, so the tables are found by results. */
const yearOf = new Map(seasons.map((s) => [s.results, s.year]));
const tables = (byYear: Record<number, Standing[]>) => (s: Pick<Season, 'results'>) =>
  byYear[yearOf.get(s.results) ?? 0] ?? [];
const useSeasonTables = () => {
  vi.mocked(driverStandings).mockImplementation(tables(driverTables));
  vi.mocked(constructorStandings).mockImplementation(tables(teamTables));
};
/* Set once, not per test: the shared stats below are worked out when the file loads. */
useSeasonTables();

const stats = careerStats(seasons, points);

describe('careerStats on an inconsistent season', () => {
  it('refuses a champion who is not entered, instead of crediting no team', () => {
    /* Results that name a driver missing from the entries, which a valid season never does. */
    const broken = { ...season(2026, [race(['ana'])], 1), entries: entries.slice(1) };
    vi.mocked(driverStandings).mockReturnValue([row('ana', 1, 10)]);
    vi.mocked(constructorStandings).mockReturnValue([row('alpha', 1, 10)]);

    expect(() => careerStats([broken], points)).toThrow(RangeError);
    useSeasonTables();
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

    it('leaves out of the qualifying head-to-head any race where either teammate set no time', () => {
      const withFailures = careerStats(
        [
          season(
            2026,
            [
              /* Dan sets no time and starts behind Carl: no comparison for either. */
              { ...race(['carl', 'ana', 'bea', 'dan']), qualifyingFailures: [car('dan')] },
              /* Carl sets no time and starts behind Dan: no comparison either. */
              {
                ...race(['dan', 'ana', 'bea', 'carl']),
                qualifyingFailures: [car('carl')],
              },
              /* Both pairs set a time: Ana starts ahead of Bea, Carl ahead of Dan. */
              race(['ana', 'bea', 'carl', 'dan']),
            ],
            3,
          ),
        ],
        points,
      );

      /* Only the third race counts for Carl and Dan; all three count for Ana. */
      expect(withFailures.drivers.get('carl')?.headToHead).toMatchObject({
        qualifyingAhead: 1,
        qualifyingBehind: 0,
      });
      expect(withFailures.drivers.get('dan')?.headToHead).toMatchObject({
        qualifyingAhead: 0,
        qualifyingBehind: 1,
      });
      expect(withFailures.drivers.get('ana')?.headToHead).toMatchObject({
        qualifyingAhead: 3,
        qualifyingBehind: 0,
      });
    });

    it('still counts the race head-to-head after a qualifying failure', () => {
      const withFailure = careerStats(
        [
          season(
            2026,
            [{ ...race(['dan', 'ana', 'bea', 'carl']), qualifyingFailures: [car('carl')] }],
            1,
          ),
        ],
        points,
      );

      expect(withFailure.drivers.get('dan')?.headToHead).toMatchObject({
        racesAhead: 1,
        qualifyingAhead: 0,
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
      // 2027 is a points tie that the standings settle in Ana's favour.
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
    /* A copy, so its stats are worked out under the tables below rather than reused. */
    const first = { ...(seasons[0] as Season) };
    /* The same season twice, so the same champions twice. */
    vi.mocked(driverStandings).mockReturnValue(driverTables[2026] ?? []);
    vi.mocked(constructorStandings).mockReturnValue(teamTables[2026] ?? []);
    const repeat = careerStats([first, { ...first, year: 2027 }], points);
    useSeasonTables();

    expect(repeat.drivers.get('ana')?.mostConsecutiveTitles).toBe(2);
    expect(repeat.teams.get('alpha')?.mostConsecutiveTitles).toBe(2);
  });

  it('asks the standings for every season, with the points table', () => {
    /* Copies, as the stats of the seasons themselves were worked out when the file loaded. */
    const copies = seasons.map((s) => ({ ...s }));
    careerStats(copies, points);

    for (const season of copies) {
      expect(driverStandings).toHaveBeenCalledWith(season, points);
      expect(constructorStandings).toHaveBeenCalledWith(season, points);
    }
  });

  describe('reusing season stats', () => {
    it('works out each season object once per points system', () => {
      const copies = seasons.map((s) => ({ ...s }));
      careerStats(copies, points);
      careerStats(copies.slice(0, 2), points);

      expect(driverStandings).toHaveBeenCalledTimes(copies.length);
      expect(constructorStandings).toHaveBeenCalledTimes(copies.length);
    });

    it('works a season out again under another points system', () => {
      const copies = seasons.map((s) => ({ ...s }));
      const otherPoints: PointsSystem = { race: [25, 18, 15] };
      careerStats(copies, points);
      careerStats(copies, otherPoints);

      expect(driverStandings).toHaveBeenCalledTimes(copies.length * 2);
      expect(driverStandings).toHaveBeenCalledWith(copies[0], otherPoints);
    });

    it('gives the same stats from reused seasons as from new ones', () => {
      expect(careerStats(seasons, points)).toEqual(
        careerStats(
          seasons.map((s) => ({ ...s })),
          points,
        ),
      );
    });

    it('joins win streaks across seasons, skipping seasons not entered', () => {
      const allAna = (year: number) =>
        season(year, [race(['ana', 'bea', 'carl', 'dan']), race(['ana', 'bea', 'carl', 'dan'])]);
      const withoutAna = (year: number) => ({
        ...season(year, [race(['bea', 'carl', 'dan'])], 1),
        entries: entries.filter((entry) => entry.driverId !== 'ana'),
      });
      vi.mocked(driverStandings).mockReturnValue([]);
      vi.mocked(constructorStandings).mockReturnValue([]);
      /* Wins the last race of 2026, all of 2027, sits out 2028, wins the first race of 2029. */
      const streak = careerStats(
        [
          season(2026, [race(['bea', 'ana']), race(['ana', 'bea'])]),
          allAna(2027),
          withoutAna(2028),
          season(2029, [race(['ana', 'bea']), race(['bea', 'ana'])]),
        ],
        points,
      );
      useSeasonTables();

      expect(streak.drivers.get('ana')?.longestWinStreak).toBe(4);
    });
  });

  describe('runningCareerStats', () => {
    /* Copies, so nothing worked out by earlier tests is reused. */
    const copies = () => seasons.map((s) => ({ ...s }));

    it('gives the same stats as careerStats over the history and current season', () => {
      const [first, second, third] = copies() as [Season, Season, Season];

      expect(runningCareerStats([first, second], third, points)).toEqual(
        careerStats([first, second, third], points),
      );
    });

    it('counts the titles of a current season once it is complete', () => {
      const [first, second] = copies() as [Season, Season];
      const running = runningCareerStats([first], second, points);

      expect(running).toEqual(careerStats([first, second], points));
      expect(running.champions.map((champion) => champion.driverId)).toEqual(['ana', 'carl']);
      expect(running.drivers.get('carl')?.titles).toBe(1);
      expect(running.teams.get('beta')?.titles).toBe(1);
    });

    it('totals the history once per history array, then only the current season', () => {
      const [first, second, third] = copies() as [Season, Season, Season];
      const history = [first, second];
      runningCareerStats(history, third, points);
      vi.mocked(driverStandings).mockClear();

      /* The next race: a new current season object, the same history array. */
      const nextRace = runningCareerStats(history, { ...third }, points);

      expect(driverStandings).toHaveBeenCalledTimes(1);
      expect(nextRace).toEqual(careerStats([first, second, third], points));
    });

    it('lists drivers new in the current season after those of the history', () => {
      const [first, second] = copies() as [Season, Season];
      const withoutDan = {
        ...first,
        entries: entries.filter((entry) => entry.driverId !== 'dan'),
      };

      expect([...runningCareerStats([withoutDan], second, points).drivers.keys()]).toEqual([
        ...careerStats([withoutDan, second], points).drivers.keys(),
      ]);
    });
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
  /* Paces the race model gives each car: Ana 87.6, Bea 87, Carl 85.7, Dan 74. */
  const paces: Record<string, number> = { ana: 87.6, bea: 87, carl: 85.7, dan: 74 };

  it('ranks drivers by the race pace the race model gives their car, fastest first', () => {
    vi.mocked(carAndDriverPace).mockImplementation((_w, _s, entry) => paces[entry.driverId] ?? 0);
    const raced = season(2026, []);

    const { drivers } = expectedPositions(world, raced);

    expect([...drivers]).toEqual([
      ['ana', 1],
      ['bea', 2],
      ['carl', 3],
      ['dan', 4],
    ]);
    for (const entry of raced.entries) {
      expect(carAndDriverPace).toHaveBeenCalledWith(world.balance.weights, raced, entry, 'race');
    }
  });

  it("ranks teams by their drivers' paces added up, ties going to the lower id", () => {
    vi.mocked(carAndDriverPace).mockImplementation((_w, _s, entry) => paces[entry.driverId] ?? 0);

    const { teams } = expectedPositions(world, season(2026, []));

    /* Alpha 174.6 against Beta 159.7. */
    expect([...teams]).toEqual([
      ['alpha', 1],
      ['beta', 2],
    ]);

    vi.mocked(carAndDriverPace).mockReturnValue(80);
    expect([...expectedPositions(world, season(2026, [])).teams]).toEqual([
      ['alpha', 1],
      ['beta', 2],
    ]);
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
