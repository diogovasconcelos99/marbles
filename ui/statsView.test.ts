import { describe, expect, it } from 'vitest';
import { createGameState, loadSeedWorld, simulateSeasons, startCareer } from '../engine';
import {
  driverProfileView,
  historyView,
  recordsView,
  RECORD_ROWS,
  statsOf,
  teamProfileView,
} from './statsView';
import { careerAfter } from './testing/careers';

const threeSeasons = () => {
  const state = simulateSeasons(
    startCareer(loadSeedWorld(), createGameState(3), 'lando-norris', 2026),
    3,
  );
  if (!state.career) throw new Error('Expected a career');
  return state.career;
};
const career = threeSeasons();

describe('driverProfileView', () => {
  it('totals the whole career, with a line per season', () => {
    const profile = driverProfileView(career, 'lando-norris');
    const stats = statsOf(career).drivers.get('lando-norris');

    expect(profile).toMatchObject({
      name: 'Lando Norris',
      teamName: 'McLaren',
      isPlayer: true,
      racePace: career.season.ratings.race['lando-norris'],
      qualifyingPace: career.season.ratings.qualifying['lando-norris'],
    });
    expect(profile?.seasons.map((s) => s.year)).toEqual([2026, 2027, 2028]);
    expect(Object.fromEntries(profile?.totals ?? [])).toMatchObject({
      Seasons: '3',
      Starts: '69',
      Wins: String(stats?.wins),
      Teams: 'McLaren',
    });
  });

  it('shows poles, front rows, wins from pole and the average grid', () => {
    const profile = driverProfileView(career, 'lando-norris');
    const stats = statsOf(career).drivers.get('lando-norris');
    if (!stats) throw new Error('Expected stats');
    const conversion = (stats.winsFromPole / stats.poles) * 100;

    expect(stats.poles).toBeGreaterThan(0);
    expect(Object.fromEntries(profile?.totals ?? [])).toMatchObject({
      Poles: String(stats.poles),
      'Front rows': String(stats.frontRows),
      'Wins from pole': `${stats.winsFromPole} of ${stats.poles} (${conversion.toFixed(1)}%)`,
      'Average grid': stats.avgGrid?.toFixed(1),
    });
    expect(profile?.seasons.map((s) => s.poles)).toEqual(stats.bySeason.map((l) => l.poles));
  });

  it('shows no pole conversion for a driver without poles', () => {
    const stats = statsOf(career).drivers;
    const withoutPoles = [...stats.values()].find((d) => d.poles === 0);
    if (!withoutPoles) throw new Error('Expected a driver without poles');
    const totals = Object.fromEntries(driverProfileView(career, withoutPoles.id)?.totals ?? []);

    expect(totals['Wins from pole']).toBe('-');
  });

  it('gives the teammate and race head-to-head for each season', () => {
    const profile = driverProfileView(career, 'lando-norris');
    const lines = statsOf(career).drivers.get('lando-norris')?.bySeason ?? [];

    expect(profile?.seasons.map((s) => s.teammateNames)).toEqual([
      'Oscar Piastri',
      'Oscar Piastri',
      'Oscar Piastri',
    ]);
    expect(profile?.seasons.map((s) => s.headToHead)).toEqual(
      lines.map((l) => `${l.headToHead.racesAhead}v${l.headToHead.racesBehind}`),
    );
    expect(profile?.seasons[0]?.headToHead).toMatch(/^\d+v\d+$/);
  });

  it('gives the age now and in each season', () => {
    const profile = driverProfileView(career, 'lando-norris');

    expect(profile).toMatchObject({ birthYear: 1999, age: career.season.year - 1999 });
    expect(profile?.seasons.map((s) => s.age)).toEqual([27, 28, 29]);
  });

  it('is null for a driver who never raced', () => {
    expect(driverProfileView(career, 'nobody')).toBeNull();
  });
});

describe('historyView', () => {
  it('lists the champion of every completed season, newest first', () => {
    const rows = historyView(career);

    expect(rows.map((r) => r.year)).toEqual([2028, 2027, 2026]);
    expect(rows.every((r) => r.driverName && r.driverTeamName && r.constructorName)).toBe(true);
  });

  it('is empty until a season is complete', () => {
    expect(historyView(careerAfter(5))).toEqual([]);
  });
});

describe('recordsView', () => {
  const tables = recordsView(career);
  const byTitle = (title: string) => tables.find((t) => t.title === title);

  it('ranks highest first, without zeros, at most a few rows', () => {
    for (const t of tables) {
      const values = t.rows.map((r) => r.value);
      expect(values).toEqual([...values].sort((a, b) => b - a));
      expect(values.every((v) => v > 0)).toBe(true);
      expect(t.rows.length).toBeLessThanOrEqual(RECORD_ROWS);
    }
  });

  it('counts three titles in total for three seasons', () => {
    const total = (title: string) => byTitle(title)?.rows.reduce((sum, row) => sum + row.value, 0);

    expect(total("Drivers' titles")).toBe(3);
    expect(total("Constructors' titles")).toBe(3);
  });

  it('ranks drivers and teams by poles and wins from pole', () => {
    const stats = statsOf(career);
    const topPoles = Math.max(...[...stats.drivers.values()].map((d) => d.poles));
    const topTeamPoles = Math.max(...[...stats.teams.values()].map((t) => t.poles));

    expect(byTitle('Poles')?.rows[0]?.value).toBe(topPoles);
    expect(byTitle('Team poles')?.rows[0]?.value).toBe(topTeamPoles);
    for (const row of byTitle('Wins from pole')?.rows ?? []) {
      expect(row.value).toBeLessThanOrEqual(stats.drivers.get(row.id)?.poles ?? 0);
    }
  });

  it('marks only the player and the teams the player drove for', () => {
    const marked = tables.flatMap((t) => t.rows.filter((r) => r.isPlayer).map((r) => r.id));

    expect(new Set(marked).size).toBeLessThanOrEqual(2);
    expect(marked.every((id) => id === 'lando-norris' || id === 'mclaren')).toBe(true);
  });
});

describe('teamProfileView', () => {
  const profile = teamProfileView(career, 'mclaren');
  const seasons = [...career.history, career.season];

  it("names the team, this season's drivers and the player's team", () => {
    expect(profile).toMatchObject({
      name: 'McLaren',
      isPlayerTeam: true,
      drivers: [
        { driverId: 'lando-norris', name: 'Lando Norris' },
        { driverId: 'oscar-piastri', name: 'Oscar Piastri' },
      ],
    });
    expect(teamProfileView(career, 'ferrari')?.isPlayerTeam).toBe(false);
  });

  it('shows the car rating of each season as it was then', () => {
    expect(profile?.seasons.map((s) => s.carRating)).toEqual(
      seasons.map((s) => s.ratings.cars['mclaren']?.carRating),
    );
    expect(Object.fromEntries(profile?.info ?? [])).toMatchObject({
      Season: '2028',
      'Car rating (debug)': String(career.season.ratings.cars['mclaren']?.carRating),
      'Reliability (debug)': '89%',
    });
  });

  it('totals the career, including titles won by its drivers', () => {
    const stats = statsOf(career);
    const totals = Object.fromEntries(profile?.totals ?? []);

    expect(totals).toMatchObject({
      Seasons: '3',
      Wins: String(stats.teams.get('mclaren')?.wins),
      Poles: String(stats.teams.get('mclaren')?.poles),
      "Drivers' titles": String(stats.champions.filter((c) => c.driverTeamId === 'mclaren').length),
    });
  });

  it('is null for a team that never raced', () => {
    expect(teamProfileView(career, 'nobody')).toBeNull();
  });
});
