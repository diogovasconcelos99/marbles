import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  constructorStandings,
  driverStandings,
  expectedPositions,
  isRookieIn,
  isSeasonComplete,
  teamOfDriver,
} from '../../../engine';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';
import { stubById } from '../../testing/engineStubs';
import { fakeCareer, fakeNames, pastSeason } from '../../testing/fakeCareer';
import {
  fakeCareerStats,
  fakeDriverSeason,
  fakeDriverStats,
  fakeTeamSeason,
  fakeTeamStats,
} from '../../testing/fakeStats';
import { standingsView } from './standingsView';

vi.mock('../../../engine');
vi.mock('../../shared/names');
vi.mock('../../shared/statsCache');

const career = fakeCareer();
const teams: Record<string, string> = { ana: 'alpha', bea: 'alpha', carl: 'beta', dan: 'beta' };

beforeEach(() => {
  stubById();
  vi.mocked(namesOf).mockReturnValue(fakeNames);
  vi.mocked(teamOfDriver).mockImplementation((_season, driverId) => teams[driverId]);
  vi.mocked(isSeasonComplete).mockReturnValue(false);
  vi.mocked(isRookieIn).mockReturnValue(false);
  vi.mocked(driverStandings).mockReturnValue([
    { id: 'carl', position: 1, points: 16, finishes: [1, 0] },
    { id: 'bea', position: 2, points: 6, finishes: [0, 1] },
  ]);
  vi.mocked(constructorStandings).mockReturnValue([
    { id: 'beta', position: 1, points: 16, finishes: [1] },
    { id: 'alpha', position: 2, points: 12, finishes: [1, 1] },
  ]);
  /*
   * Career totals that differ from the lines of 2027, the season shown by default, so the tests
   * show the view reads the season's own line.
   */
  const driverStats = (id: string, line: { poles: number; podiums: number; dnfs: number }) =>
    fakeDriverStats(id, {
      poles: 9,
      podiums: 9,
      dnfs: 9,
      bySeason: [fakeDriverSeason({ year: 2026 }), fakeDriverSeason({ year: 2027, ...line })],
    });
  const teamStats = (id: string, line: { poles: number; podiums: number; dnfs: number }) =>
    fakeTeamStats(id, {
      poles: 9,
      podiums: 9,
      dnfs: 9,
      bySeason: [fakeTeamSeason({ year: 2026 }), fakeTeamSeason({ year: 2027, ...line })],
    });
  vi.mocked(statsOf).mockReturnValue(
    fakeCareerStats({
      drivers: [
        driverStats('carl', { poles: 1, podiums: 2, dnfs: 0 }),
        driverStats('bea', { poles: 1, podiums: 1, dnfs: 1 }),
      ],
      teams: [
        teamStats('beta', { poles: 1, podiums: 3, dnfs: 1 }),
        teamStats('alpha', { poles: 1, podiums: 4, dnfs: 1 }),
      ],
    }),
  );
  vi.mocked(expectedPositions).mockReturnValue({
    drivers: new Map([
      ['carl', 1],
      ['bea', 3],
    ]),
    teams: new Map([
      ['alpha', 1],
      ['beta', 2],
    ]),
  });
});

describe('standingsView', () => {
  it('turns the drivers standings into rows, with stats from the season and its ratings', () => {
    expect(standingsView(career).drivers).toEqual([
      {
        id: 'carl',
        position: 1,
        name: 'Driver carl',
        teamId: 'beta',
        teamName: 'Team of carl',
        points: 16,
        wins: 1,
        poles: 1,
        podiums: 2,
        dnfs: 0,
        debug: { race: 92, qualifying: 91, form: 0, expected: 1 },
        isPlayer: false,
        markers: { rookie: false, titles: 0 },
      },
      {
        id: 'bea',
        position: 2,
        name: 'Driver bea',
        teamId: 'alpha',
        teamName: 'Team of bea',
        points: 6,
        wins: 0,
        poles: 1,
        podiums: 1,
        dnfs: 1,
        debug: { race: 85, qualifying: 84, form: -0.5, expected: 3 },
        isPlayer: true,
        markers: { rookie: false, titles: 0 },
      },
    ]);
  });

  it('turns the constructors standings into rows, marking the player team', () => {
    expect(standingsView(career).constructors).toEqual([
      {
        id: 'beta',
        position: 1,
        name: 'Team beta',
        points: 16,
        wins: 1,
        poles: 1,
        podiums: 3,
        dnfs: 1,
        debug: { race: 80, reliability: 0.85, form: -2, expected: 2 },
        isPlayer: false,
      },
      {
        id: 'alpha',
        position: 2,
        name: 'Team alpha',
        points: 12,
        wins: 1,
        poles: 1,
        podiums: 4,
        dnfs: 1,
        debug: { race: 90, reliability: 0.9, form: 1, expected: 1 },
        isPlayer: true,
      },
    ]);
  });

  it('asks the engine about the season shown, with the career points system', () => {
    const view = standingsView(career, pastSeason);

    expect(view.year).toBe(2026);
    expect(driverStandings).toHaveBeenCalledWith(pastSeason, career.world.points);
    expect(constructorStandings).toHaveBeenCalledWith(pastSeason, career.world.points);
    expect(statsOf).toHaveBeenCalledWith(career);
    expect(expectedPositions).toHaveBeenCalledWith(career.world, pastSeason);
    expect(namesOf).toHaveBeenCalledWith({ world: career.world, season: pastSeason });
  });

  it('marks rookies and counts the titles each driver won before this season', () => {
    vi.mocked(isRookieIn).mockImplementation((driver, year) => driver.debutYear === year);
    const world = {
      ...career.world,
      drivers: career.world.drivers.map((d) => (d.id === 'bea' ? { ...d, debutYear: 2027 } : d)),
    };
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({
        champions: [
          { year: 2024, driverId: 'carl', driverTeamId: 'beta', constructorId: 'beta' },
          { year: 2026, driverId: 'carl', driverTeamId: 'beta', constructorId: 'beta' },
        ],
      }),
    );

    expect(standingsView({ ...career, world }).drivers.map((row) => [row.id, row.markers])).toEqual(
      [
        ['carl', { rookie: false, titles: 2 }],
        ['bea', { rookie: true, titles: 0 }],
      ],
    );
  });

  it("counts only the titles won before the season shown, not that season's own", () => {
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({
        champions: [
          { year: 2024, driverId: 'carl', driverTeamId: 'beta', constructorId: 'beta' },
          { year: 2026, driverId: 'carl', driverTeamId: 'beta', constructorId: 'beta' },
        ],
      }),
    );

    expect(standingsView(career, pastSeason).drivers[0]?.markers).toEqual({
      rookie: false,
      titles: 1,
    });
  });

  it('is complete once the engine says the season is', () => {
    expect(standingsView(career).complete).toBe(false);

    vi.mocked(isSeasonComplete).mockReturnValue(true);

    expect(standingsView(career).complete).toBe(true);
  });

  it('shows zeros for a driver or team missing from the stats', () => {
    vi.mocked(statsOf).mockReturnValue(fakeCareerStats({}));
    const [carl] = standingsView(career).drivers;

    expect(carl).toMatchObject({ poles: 0, podiums: 0, dnfs: 0 });
  });
});
