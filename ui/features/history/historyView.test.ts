import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ageIn,
  careerSeasons,
  careerStartYear,
  driversOfTeam,
  isActive,
  isProspect,
  noDriverStats,
  rankAmong,
  teamOfDriver,
} from '../../../engine';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';
import { stubById } from '../../testing/engineStubs';
import { currentSeason, fakeCareer, fakeNames, pastSeason } from '../../testing/fakeCareer';
import { fakeCareerStats, fakeDriverStats, fakeTeamStats } from '../../testing/fakeStats';
import { historyView, RECORD_ROWS, recordsView } from './historyView';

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
  vi.mocked(isActive).mockImplementation((driver) => driver.retiredAfter === undefined);
  vi.mocked(noDriverStats).mockImplementation((id) => fakeDriverStats(id));
  vi.mocked(rankAmong).mockImplementation((carRating) => carRanks[carRating] ?? 0);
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

  it("marks only the player's current team", () => {
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({
        drivers: [fakeDriverStats('bea', { teamIds: ['alpha', 'beta'] })],
        teams: [fakeTeamStats('alpha', { poles: 3 }), fakeTeamStats('beta', { poles: 2 })],
      }),
    );

    expect(byTitle('Team poles')?.rows).toEqual([
      { id: 'alpha', name: 'Team alpha', value: 3, isPlayer: true },
      { id: 'beta', name: 'Team beta', value: 2, isPlayer: false },
    ]);
  });

  it('marks no team once the player has retired', () => {
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({
        drivers: [fakeDriverStats('bea', { teamIds: ['alpha'] })],
        teams: [fakeTeamStats('alpha', { poles: 3 })],
      }),
    );
    const drivers = career.world.drivers.map((driver) =>
      driver.id === 'bea' ? { ...driver, retiredAfter: 2026 } : driver,
    );
    const retired = { ...career, world: { ...career.world, drivers } };

    expect(recordsView(retired).find((t) => t.title === 'Team poles')?.rows).toEqual([
      { id: 'alpha', name: 'Team alpha', value: 3, isPlayer: false },
    ]);
  });

  it('marks no team while the player has no seat', () => {
    vi.mocked(statsOf).mockReturnValue(
      fakeCareerStats({ teams: [fakeTeamStats('alpha', { poles: 3 })] }),
    );
    vi.mocked(teamOfDriver).mockReturnValue(undefined);

    expect(byTitle('Team poles')?.rows).toEqual([
      { id: 'alpha', name: 'Team alpha', value: 3, isPlayer: false },
    ]);
  });
});
