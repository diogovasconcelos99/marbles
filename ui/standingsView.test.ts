import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  careerStats,
  constructorStandings,
  driverStandings,
  expectedPositions,
  isSeasonComplete,
  teamOfDriver,
} from '../engine';
import { namesOf } from './names';
import { standingsView } from './standingsView';
import { fakeCareer, fakeNames, pastSeason } from './testing/fakeCareer';
import { fakeCareerStats, fakeDriverStats, fakeTeamStats } from './testing/fakeStats';

vi.mock('../engine');
vi.mock('./names');

const career = fakeCareer();
const teams: Record<string, string> = { ana: 'alpha', bea: 'alpha', carl: 'beta', dan: 'beta' };

beforeEach(() => {
  vi.mocked(namesOf).mockReturnValue(fakeNames);
  vi.mocked(teamOfDriver).mockImplementation((_season, driverId) => teams[driverId]);
  vi.mocked(isSeasonComplete).mockReturnValue(false);
  vi.mocked(driverStandings).mockReturnValue([
    { id: 'carl', position: 1, points: 16, finishes: [1, 0] },
    { id: 'bea', position: 2, points: 6, finishes: [0, 1] },
  ]);
  vi.mocked(constructorStandings).mockReturnValue([
    { id: 'beta', position: 1, points: 16, finishes: [1] },
    { id: 'alpha', position: 2, points: 12, finishes: [1, 1] },
  ]);
  vi.mocked(careerStats).mockReturnValue(
    fakeCareerStats({
      drivers: [
        fakeDriverStats('carl', { poles: 1, podiums: 2, dnfs: 0 }),
        fakeDriverStats('bea', { poles: 1, podiums: 1, dnfs: 1 }),
      ],
      teams: [
        fakeTeamStats('beta', { poles: 1, podiums: 3, dnfs: 1 }),
        fakeTeamStats('alpha', { poles: 1, podiums: 4, dnfs: 1 }),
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
    expect(careerStats).toHaveBeenCalledWith([pastSeason], career.world.points);
    expect(expectedPositions).toHaveBeenCalledWith(career.world, pastSeason);
    expect(namesOf).toHaveBeenCalledWith({ world: career.world, season: pastSeason });
  });

  it('is complete once the engine says the season is', () => {
    expect(standingsView(career).complete).toBe(false);

    vi.mocked(isSeasonComplete).mockReturnValue(true);

    expect(standingsView(career).complete).toBe(true);
  });

  it('shows zeros for a driver or team missing from the stats', () => {
    vi.mocked(careerStats).mockReturnValue(fakeCareerStats({}));
    const [carl] = standingsView(career).drivers;

    expect(carl).toMatchObject({ poles: 0, podiums: 0, dnfs: 0 });
  });
});
