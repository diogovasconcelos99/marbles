import { careerStats, type Career, type HeadToHead } from '../engine';
import { namesOf } from './names';

/** Stats over the whole career so far: every past season plus the current one. */
export function statsOf(career: Career) {
  return careerStats([...career.history, career.season], career.world.points);
}

export interface ProfileSeasonRow {
  readonly year: number;
  readonly teamName: string;
  readonly position: number;
  readonly points: number;
  readonly wins: number;
  readonly podiums: number;
  readonly dnfs: number;
  /** The teammate(s) that season, joined with commas. */
  readonly teammateNames: string;
  /** Races where both finished, as "ahead v behind", such as "13v10". */
  readonly headToHead: string;
  /** False for the season still being raced, whose position is provisional. */
  readonly complete: boolean;
}

export interface DriverProfileView {
  readonly driverId: string;
  readonly name: string;
  /** The team for the current season. Empty if the driver is not entered this season. */
  readonly teamName: string;
  readonly isPlayer: boolean;
  /** Debug: the driver's skill rating in the career's world. */
  readonly skill: number | null;
  /** Label and value pairs, in display order. */
  readonly totals: readonly (readonly [label: string, value: string])[];
  readonly headToHead: HeadToHead;
  /** Oldest first. */
  readonly seasons: readonly ProfileSeasonRow[];
}

const decimal = (value: number | null) => (value === null ? '-' : value.toFixed(1));

export function driverProfileView(career: Career, driverId: string): DriverProfileView | null {
  const stats = statsOf(career).drivers.get(driverId);
  if (!stats) return null;
  const names = namesOf(career);
  const seasonsByYear = new Map(
    [...career.history, career.season].map((season) => [season.year, season]),
  );
  const teammatesIn = (year: number, teamId: string) =>
    (seasonsByYear.get(year)?.entries ?? [])
      .filter((e) => e.teamId === teamId && e.driverId !== driverId)
      .map((e) => names.driver(e.driverId))
      .join(', ');

  return {
    driverId,
    name: names.driver(driverId),
    teamName: names.teamOfDriver(driverId),
    isPlayer: driverId === career.playerDriverId,
    skill: career.world.drivers.find((d) => d.id === driverId)?.skill ?? null,
    totals: [
      ['Seasons', String(stats.seasons)],
      ['Titles', String(stats.titles)],
      ['Starts', String(stats.starts)],
      ['Wins', String(stats.wins)],
      ['Podiums', String(stats.podiums)],
      ['Points finishes', String(stats.pointsFinishes)],
      ['DNFs', String(stats.dnfs)],
      ['Points', String(stats.points)],
      ['Win rate', stats.starts > 0 ? `${((stats.wins / stats.starts) * 100).toFixed(1)}%` : '-'],
      ['Best finish', stats.bestFinish === null ? '-' : `P${stats.bestFinish}`],
      ['Average finish', decimal(stats.avgFinish)],
      ['Longest win streak', String(stats.longestWinStreak)],
      ['Teams', stats.teamIds.map(names.team).join(', ')],
    ],
    headToHead: stats.headToHead,
    seasons: stats.bySeason.map((line) => ({
      year: line.year,
      teamName: names.team(line.teamId),
      position: line.position,
      points: line.points,
      wins: line.wins,
      podiums: line.podiums,
      dnfs: line.dnfs,
      teammateNames: teammatesIn(line.year, line.teamId),
      headToHead: `${line.headToHead.racesAhead}v${line.headToHead.racesBehind}`,
      complete: line.complete,
    })),
  };
}

export interface HistoryRow {
  readonly year: number;
  readonly driverId: string;
  readonly driverName: string;
  readonly driverTeamName: string;
  readonly constructorName: string;
  /** The player won the drivers' title that year. */
  readonly isPlayer: boolean;
}

/** Champions of every completed season, newest first. */
export function historyView(career: Career): HistoryRow[] {
  const names = namesOf(career);
  return statsOf(career)
    .champions.map((c) => ({
      year: c.year,
      driverId: c.driverId,
      driverName: names.driver(c.driverId),
      driverTeamName: names.team(c.driverTeamId),
      constructorName: names.team(c.constructorId),
      isPlayer: c.driverId === career.playerDriverId,
    }))
    .reverse();
}

export interface RecordRow {
  readonly id: string;
  readonly name: string;
  readonly value: number;
  readonly isPlayer: boolean;
}

export interface RecordTable {
  readonly title: string;
  /** Driver tables link to profiles; team tables do not. */
  readonly kind: 'driver' | 'team';
  /** Highest first, at most `RECORD_ROWS`, leaving out zeros. */
  readonly rows: readonly RecordRow[];
}

export const RECORD_ROWS = 5;

export function recordsView(career: Career): RecordTable[] {
  const stats = statsOf(career);
  const names = namesOf(career);
  const playerTeamIds = new Set(stats.drivers.get(career.playerDriverId)?.teamIds ?? []);

  const table = <T extends { readonly id: string }>(
    title: string,
    kind: 'driver' | 'team',
    items: Iterable<T>,
    value: (item: T) => number,
  ): RecordTable => ({
    title,
    kind,
    rows: [...items]
      .map((item) => ({
        id: item.id,
        name: kind === 'driver' ? names.driver(item.id) : names.team(item.id),
        value: value(item),
        isPlayer:
          kind === 'driver' ? item.id === career.playerDriverId : playerTeamIds.has(item.id),
      }))
      .filter((row) => row.value > 0)
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
      .slice(0, RECORD_ROWS),
  });

  const all = [...stats.drivers.values()];
  const teams = [...stats.teams.values()];
  return [
    table("Drivers' titles", 'driver', all, (d) => d.titles),
    table('Wins', 'driver', all, (d) => d.wins),
    table('Podiums', 'driver', all, (d) => d.podiums),
    table('Points', 'driver', all, (d) => d.points),
    table('Longest win streak', 'driver', all, (d) => d.longestWinStreak),
    table('Consecutive titles', 'driver', all, (d) => d.mostConsecutiveTitles),
    table("Constructors' titles", 'team', teams, (t) => t.titles),
    table('Team wins', 'team', teams, (t) => t.wins),
    table('One-twos', 'team', teams, (t) => t.oneTwos),
  ];
}
