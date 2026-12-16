import { careerSeasons, expectedPositions, teamOfDriver, type Career } from '../../../engine';
import { carRankIn } from '../../shared/carRank';
import type { DriverRef } from '../../shared/components/DriverListLink';
import type { Fact } from '../../shared/components/FactsTable';
import { NO_VALUE, percent, position, rating } from '../../shared/format';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';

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
