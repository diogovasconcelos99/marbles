import {
  careerStats,
  constructorStandings,
  driverStandings,
  expectedPositions,
  isSeasonComplete,
  type Career,
} from '../engine';
import { namesOf } from './names';

export interface StandingRow {
  readonly id: string;
  readonly position: number;
  readonly name: string;
  /** The driver's team. Absent in the constructors' table. */
  readonly teamId?: string;
  readonly teamName?: string;
  readonly points: number;
  readonly wins: number;
  readonly podiums: number;
  /** Cars that did not finish: one per race for a driver, up to two for a team. */
  readonly dnfs: number;
  /** Debug values from the career's world, shown while the game is being balanced. */
  readonly debug: StandingDebug;
  /** The player's driver, or the player's team in the constructors' table. */
  readonly isPlayer: boolean;
}

export interface StandingDebug {
  /** Driver skill, or the team's car rating. */
  readonly rating: number;
  /** Team reliability: the chance that one car finishes a race. Absent for drivers. */
  readonly reliability?: number;
  /** This season's form offset, in rating points. */
  readonly form: number;
  /** Where pace alone (rating plus form, no noise or failures) would place them. */
  readonly expected: number;
}

export interface StandingsView {
  readonly year: number;
  readonly drivers: readonly StandingRow[];
  readonly constructors: readonly StandingRow[];
  /** Set once every race is run: the leaders are then the champions. */
  readonly complete: boolean;
}

export function standingsView(career: Career): StandingsView {
  const { playerDriverId, world, season } = career;
  const names = namesOf(career);
  const playerTeamId = season.entries.find((e) => e.driverId === playerDriverId)?.teamId;
  const stats = careerStats([season], world.points);
  const expected = expectedPositions(world, season);
  const teamOf = (driverId: string) => season.entries.find((e) => e.driverId === driverId)?.teamId;

  return {
    year: season.year,
    drivers: driverStandings(season, world.points).map((row) => ({
      id: row.id,
      position: row.position,
      name: names.driver(row.id),
      teamId: teamOf(row.id) ?? '',
      teamName: names.teamOfDriver(row.id),
      points: row.points,
      wins: row.finishes[0] ?? 0,
      podiums: stats.drivers.get(row.id)?.podiums ?? 0,
      dnfs: stats.drivers.get(row.id)?.dnfs ?? 0,
      debug: {
        rating: season.ratings.drivers[row.id] ?? 0,
        form: season.form.drivers[row.id] ?? 0,
        expected: expected.drivers.get(row.id) ?? 0,
      },
      isPlayer: row.id === playerDriverId,
    })),
    constructors: constructorStandings(season, world.points).map((row) => ({
      id: row.id,
      position: row.position,
      name: names.team(row.id),
      points: row.points,
      wins: row.finishes[0] ?? 0,
      podiums: stats.teams.get(row.id)?.podiums ?? 0,
      dnfs: stats.teams.get(row.id)?.dnfs ?? 0,
      debug: {
        rating: season.ratings.cars[row.id]?.carRating ?? 0,
        reliability: season.ratings.cars[row.id]?.reliability ?? 0,
        form: season.form.teams[row.id] ?? 0,
        expected: expected.teams.get(row.id) ?? 0,
      },
      isPlayer: row.id === playerTeamId,
    })),
    complete: isSeasonComplete(season),
  };
}
