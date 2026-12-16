import {
  ageIn,
  byId,
  careerSeasons,
  careerStartYear,
  driversOfTeam,
  isProspect,
  isRookieIn,
  noDriverStats,
  teamOfDriver,
  type Career,
  type Driver,
  type DriverSeason,
  type HeadToHead,
  type RetirementReason,
} from '../../../engine';
import { carRankIn } from '../../shared/carRank';
import type { DriverRef } from '../../shared/components/DriverListLink';
import type { Fact } from '../../shared/components/FactsTable';
import { decimal, NO_VALUE, percent, position, versus } from '../../shared/format';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';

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
  /** For a driver who joined as a prospect, the season they joined the pool for. Null otherwise. */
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
  const driver = byId(career.world.drivers, driverId);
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
  const careerStart = careerStartYear(career);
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
