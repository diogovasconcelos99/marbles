import {
  ageIn,
  careerSeasons,
  driversOfTeam,
  expectedPositions,
  isProspect,
  isRookieIn,
  noDriverStats,
  teamOfDriver,
  type Career,
  type Driver,
  type DriverSeason,
  type HeadToHead,
  type RetirementReason,
  type Season,
} from '../engine';
import { decimal, NO_VALUE, percent, position, rating, versus } from './format';
import { namesOf } from './names';
import { statsOf } from './statsCache';

/** A label and its value, as shown in a profile's facts tables. */
export type Fact = readonly [label: string, value: string];

export interface ProfileSeasonRow {
  readonly kind: 'raced';
  readonly year: number;
  /** The driver's age that season. */
  readonly age: number;
  readonly teamId: string;
  readonly teamName: string;
  /** The car's rating that season. */
  readonly carRating: number;
  /** Where the car ranked on rating among that season's cars: 1 for the fastest. */
  readonly carRank: number;
  /** Debug: the driver's race and qualifying pace that season. */
  readonly racePace: number;
  readonly qualifyingPace: number;
  readonly position: number;
  readonly points: number;
  readonly wins: number;
  readonly podiums: number;
  readonly dnfs: number;
  readonly poles: number;
  /** The teammate(s) that season, in entry order. */
  readonly teammates: readonly DriverRef[];
  /** Against teammates in races where both finished, as "ahead - behind", such as "13 - 10". */
  readonly raceHeadToHead: string;
  /** Against teammates on the starting grid, as "ahead - behind". */
  readonly qualifyingHeadToHead: string;
  /** False for the season still being raced, whose position is provisional. */
  readonly complete: boolean;
}

/** A season of the career the driver spent in the world without a seat: a prospect or free agent. */
export interface ProfileSeatlessRow {
  readonly kind: 'seatless';
  readonly year: number;
  /** The driver's age that season. */
  readonly age: number;
  /** Debug: the driver's race and qualifying pace that season. Null if the season has no record. */
  readonly racePace: number | null;
  readonly qualifyingPace: number | null;
}

export interface DriverProfileView {
  readonly driverId: string;
  readonly name: string;
  /** The team for the current season. Empty if the driver is not entered this season. */
  readonly teamId: string;
  readonly teamName: string;
  readonly isPlayer: boolean;
  readonly nationality: string;
  /** The last season raced, once retired. */
  readonly retiredAfter: number | null;
  /** Why the driver retired, once retired. */
  readonly retirementReason: RetirementReason | null;
  /** True for a driver who has never raced: they wait in the free-agent pool. */
  readonly prospect: boolean;
  /** The first season raced. Null for a prospect. */
  readonly debutYear: number | null;
  /** For a generated driver, the season they joined the pool for. Null for seed drivers. */
  readonly prospectSince: number | null;
  /** True in the driver's first season, when it is the current one. */
  readonly rookie: boolean;
  /** Years the driver won the title, oldest first. */
  readonly titleYears: readonly number[];
  /** The driver's age in the current season. */
  readonly age: number;
  readonly birthYear: number;
  /**
   * Debug: the driver's race and qualifying pace this season. Off the grid, the pace the season
   * recorded for its free agents; null for a retired driver who is not entered.
   */
  readonly racePace: number | null;
  readonly qualifyingPace: number | null;
  /** Label and value pairs, in display order. */
  readonly totals: readonly Fact[];
  readonly headToHead: HeadToHead;
  /**
   * Every season of the career from the driver's first in the world to their last: the seasons
   * raced and those spent without a seat. Oldest first.
   */
  readonly seasons: readonly (ProfileSeasonRow | ProfileSeatlessRow)[];
}

export function driverProfileView(career: Career, driverId: string): DriverProfileView | null {
  const allStats = statsOf(career);
  const driver = career.world.drivers.find((d) => d.id === driverId);
  if (!driver) return null;
  /* A driver who has not raced yet, such as a prospect, has a profile with nothing in it. */
  const stats = allStats.drivers.get(driverId) ?? noDriverStats(driverId);
  /* Off the grid, the pace recorded for the season's free agents; none for a retired driver. */
  const freeAgentPace = career.season.ratings.freeAgents?.[driverId];
  const names = namesOf(career);
  const seasonsByYear = new Map(careerSeasons(career).map((season) => [season.year, season]));
  const teammatesIn = (year: number, teamId: string) => {
    const season = seasonsByYear.get(year);
    return (season ? driversOfTeam(season, teamId) : [])
      .filter((id) => id !== driverId)
      .map((id): DriverRef => ({ driverId: id, name: names.driver(id) }));
  };

  const carIn = (year: number, teamId: string) => {
    const season = seasonsByYear.get(year);
    const carRating = season?.ratings.cars[teamId]?.carRating ?? 0;
    return { carRating, carRank: carRankIn(season, carRating) };
  };

  const seatless = (year: number): ProfileSeatlessRow => {
    const pace = seasonsByYear.get(year)?.ratings.freeAgents?.[driverId];
    return {
      kind: 'seatless',
      year,
      age: ageIn(driver, year),
      racePace: pace?.race ?? null,
      qualifyingPace: pace?.qualifying ?? null,
    };
  };

  const raced = (line: DriverSeason): ProfileSeasonRow => ({
    kind: 'raced',
    year: line.year,
    age: ageIn(driver, line.year),
    teamId: line.teamId,
    teamName: names.team(line.teamId),
    ...carIn(line.year, line.teamId),
    racePace: line.racePace,
    qualifyingPace: line.qualifyingPace,
    position: line.position,
    points: line.points,
    wins: line.wins,
    podiums: line.podiums,
    dnfs: line.dnfs,
    poles: line.poles,
    teammates: teammatesIn(line.year, line.teamId),
    raceHeadToHead: versus(line.headToHead.racesAhead, line.headToHead.racesBehind),
    qualifyingHeadToHead: versus(line.headToHead.qualifyingAhead, line.headToHead.qualifyingBehind),
    complete: line.complete,
  });

  return {
    driverId,
    name: names.driver(driverId),
    teamId: teamOfDriver(career.season, driverId) ?? '',
    teamName: names.teamOfDriver(driverId),
    isPlayer: driverId === career.playerDriverId,
    nationality: driver.nationality,
    retiredAfter: driver.retiredAfter ?? null,
    retirementReason: driver.retirementReason ?? null,
    prospect: isProspect(driver),
    debutYear: driver.debutYear ?? null,
    prospectSince: driver.prospectSince ?? null,
    rookie: isRookieIn(driver, career.season.year),
    titleYears: allStats.champions.filter((c) => c.driverId === driverId).map((c) => c.year),
    age: ageIn(driver, career.season.year),
    birthYear: driver.birthYear,
    racePace: career.season.ratings.race[driverId] ?? freeAgentPace?.race ?? null,
    qualifyingPace: career.season.ratings.qualifying[driverId] ?? freeAgentPace?.qualifying ?? null,
    totals: [
      ['Seasons', String(stats.seasons)],
      ['Titles', String(stats.titles)],
      ['Starts', String(stats.starts)],
      ['Wins', String(stats.wins)],
      ['Podiums', String(stats.podiums)],
      ['Points finishes', String(stats.pointsFinishes)],
      ['DNFs', String(stats.dnfs)],
      ['Points', String(stats.points)],
      ['Win rate', stats.starts > 0 ? percent(stats.wins / stats.starts, 1) : NO_VALUE],
      ['Poles', String(stats.poles)],
      ['Front rows', String(stats.frontRows)],
      [
        'Wins from pole',
        stats.poles > 0
          ? `${stats.winsFromPole} of ${stats.poles} (${percent(stats.winsFromPole / stats.poles, 1)})`
          : NO_VALUE,
      ],
      ['Average grid', decimal(stats.avgGrid)],
      ['Best finish', position(stats.bestFinish)],
      ['Average finish', decimal(stats.avgFinish)],
      ['Longest win streak', String(stats.longestWinStreak)],
      ['Teams', stats.teamIds.map(names.team).join(', ')],
    ],
    headToHead: stats.headToHead,
    seasons: seasonsInWorld(career, driver, stats.bySeason).map((line) =>
      line.kind === 'seatless' ? seatless(line.year) : raced(line.season),
    ),
  };
}

/**
 * The driver's seasons from their first in the career's world, the season they joined the pool
 * for or the career's first, to their last: the current season, or the one they retired after.
 * Seasons they raced carry their line; the others are seatless.
 */
function seasonsInWorld(
  career: Career,
  driver: Driver,
  racedSeasons: readonly DriverSeason[],
): ({ kind: 'raced'; year: number; season: DriverSeason } | { kind: 'seatless'; year: number })[] {
  const racedByYear = new Map(racedSeasons.map((line) => [line.year, line]));
  const careerStart = careerSeasons(career)[0]?.year ?? career.season.year;
  const first = Math.max(careerStart, driver.prospectSince ?? driver.debutYear ?? careerStart);
  const last = Math.min(driver.retiredAfter ?? career.season.year, career.season.year);
  const years = new Set(racedByYear.keys());
  for (let year = first; year <= last; year++) years.add(year);

  return [...years]
    .sort((a, b) => a - b)
    .map((year) => {
      const season = racedByYear.get(year);
      return season ? { kind: 'raced', year, season } : { kind: 'seatless', year };
    });
}

export interface HistoryRow {
  readonly year: number;
  readonly driverId: string;
  readonly driverName: string;
  readonly driverTeamId: string;
  readonly driverTeamName: string;
  readonly constructorId: string;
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
      driverTeamId: c.driverTeamId,
      driverTeamName: names.team(c.driverTeamId),
      constructorId: c.constructorId,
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
    table('Poles', 'driver', all, (d) => d.poles),
    table('Wins from pole', 'driver', all, (d) => d.winsFromPole),
    table('Podiums', 'driver', all, (d) => d.podiums),
    table('Points', 'driver', all, (d) => d.points),
    table('Consecutive wins', 'driver', all, (d) => d.longestWinStreak),
    table('Consecutive titles', 'driver', all, (d) => d.mostConsecutiveTitles),
    table("Constructors' titles", 'team', teams, (t) => t.titles),
    table('Team wins', 'team', teams, (t) => t.wins),
    table('Team poles', 'team', teams, (t) => t.poles),
    table('One-twos', 'team', teams, (t) => t.oneTwos),
  ];
}

/**
 * Where a car of this rating ranks among the season's cars: 1 for the fastest. Tied cars share a
 * rank, as in "joint second".
 */
function carRankIn(season: Season | undefined, carRating: number): number {
  const cars = Object.values(season?.ratings.cars ?? {});
  return cars.filter((car) => car.carRating > carRating).length + 1;
}

export interface DriverRef {
  readonly driverId: string;
  readonly name: string;
}

export interface TeamSeasonRow {
  readonly year: number;
  readonly drivers: readonly DriverRef[];
  /** Position in the constructors' standings; provisional while `complete` is false. */
  readonly position: number;
  readonly points: number;
  readonly wins: number;
  readonly podiums: number;
  readonly oneTwos: number;
  readonly dnfs: number;
  readonly poles: number;
  /** Debug: the car's ratings that season, and where pace alone would have placed the team. */
  readonly carRating: number;
  /** Where the car ranked on rating among that season's cars: 1 for the fastest. */
  readonly carRank: number;
  readonly reliability: number;
  readonly expected: number;
  readonly complete: boolean;
}

export interface TeamProfileView {
  readonly teamId: string;
  readonly name: string;
  /** The player drives for this team this season. */
  readonly isPlayerTeam: boolean;
  /** This season's drivers. Empty if the team is not entered this season. */
  readonly drivers: readonly DriverRef[];
  /** This season, ready to display as label and value pairs. Debug ratings included. */
  readonly info: readonly Fact[];
  /** Totals since the start of the career, as label and value pairs. */
  readonly totals: readonly Fact[];
  /** Oldest first. */
  readonly seasons: readonly TeamSeasonRow[];
}

export function teamProfileView(career: Career, teamId: string): TeamProfileView | null {
  const all = statsOf(career);
  const stats = all.teams.get(teamId);
  if (!stats) return null;
  const names = namesOf(career);
  const ref = (driverId: string): DriverRef => ({ driverId, name: names.driver(driverId) });
  const seasons = new Map(careerSeasons(career).map((s) => [s.year, s]));

  const current = stats.bySeason.find((line) => line.year === career.season.year);
  const car = career.season.ratings.cars[teamId];
  const finalPositions = stats.bySeason.filter((line) => line.complete).map((l) => l.position);
  const bestPosition = finalPositions.length > 0 ? Math.min(...finalPositions) : null;

  return {
    teamId,
    name: names.team(teamId),
    isPlayerTeam: teamOfDriver(career.season, career.playerDriverId) === teamId,
    drivers: (current?.driverIds ?? []).map(ref),
    info: current
      ? [
          ['Season', String(current.year)],
          ['Position', position(current.position, current.complete)],
          ['Points', String(current.points)],
          ['Car rating (debug)', car ? rating(car.carRating) : NO_VALUE],
          ['Reliability (debug)', car ? percent(car.reliability) : NO_VALUE],
        ]
      : [],
    totals: [
      ['Seasons', String(stats.seasons)],
      ["Constructors' titles", String(stats.titles)],
      ["Drivers' titles", String(all.champions.filter((c) => c.driverTeamId === teamId).length)],
      ['Best position', position(bestPosition)],
      ['Starts', String(stats.starts)],
      ['Wins', String(stats.wins)],
      ['Poles', String(stats.poles)],
      ['Podiums', String(stats.podiums)],
      ['One-twos', String(stats.oneTwos)],
      ['DNFs', String(stats.dnfs)],
      ['Points', String(stats.points)],
    ],
    seasons: stats.bySeason.map((line) => {
      const season = seasons.get(line.year);
      return {
        year: line.year,
        drivers: line.driverIds.map(ref),
        position: line.position,
        points: line.points,
        wins: line.wins,
        podiums: line.podiums,
        oneTwos: line.oneTwos,
        dnfs: line.dnfs,
        poles: line.poles,
        carRating: line.carRating,
        carRank: carRankIn(season, line.carRating),
        reliability: line.reliability,
        expected: season ? (expectedPositions(career.world, season).teams.get(teamId) ?? 0) : 0,
        complete: line.complete,
      };
    }),
  };
}
