import {
  careerSeasons,
  careerStats,
  constructorStandings,
  driverStandings,
  expectedPositions,
  isRookieIn,
  isSeasonComplete,
  teamOfDriver,
  type Career,
  type Season,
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
  /** Races started on pole: by the driver, or by either of the team's cars. */
  readonly poles: number;
  readonly podiums: number;
  /** Cars that did not finish: one per race for a driver, up to two for a team. */
  readonly dnfs: number;
  /** Debug values from the career's world, shown while the game is being balanced. */
  readonly debug: StandingDebug;
  /** The player's driver, or the player's team in the constructors' table. */
  readonly isPlayer: boolean;
  /** Set for drivers only. */
  readonly markers?: DriverMarkers;
}

export interface DriverMarkers {
  /** True in the driver's first season. */
  readonly rookie: boolean;
  /** Titles won in the career before this season. */
  readonly titles: number;
}

export interface StandingDebug {
  /** The driver's race pace, or the team's car rating. */
  readonly race: number;
  /** The driver's qualifying pace. Absent for teams. */
  readonly qualifying?: number;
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

/** The standings of a season of the career, the current one by default. */
export function standingsView(career: Career, season: Season = career.season): StandingsView {
  const { playerDriverId, world } = career;
  const names = namesOf({ world, season });
  const playerTeamId = teamOfDriver(season, playerDriverId);
  const stats = careerStats([season], world.points);
  const expected = expectedPositions(world, season);
  const earlierSeasons = careerSeasons(career).filter((past) => past.year < season.year);
  const { champions } = careerStats(earlierSeasons, world.points);
  const markersOf = (driverId: string): DriverMarkers => {
    const driver = world.drivers.find((d) => d.id === driverId);
    return {
      rookie: driver !== undefined && isRookieIn(driver, season.year),
      titles: champions.filter((champion) => champion.driverId === driverId).length,
    };
  };

  return {
    year: season.year,
    drivers: driverStandings(season, world.points).map((row) => ({
      id: row.id,
      position: row.position,
      name: names.driver(row.id),
      teamId: teamOfDriver(season, row.id) ?? '',
      teamName: names.teamOfDriver(row.id),
      points: row.points,
      wins: row.finishes[0] ?? 0,
      poles: stats.drivers.get(row.id)?.poles ?? 0,
      podiums: stats.drivers.get(row.id)?.podiums ?? 0,
      dnfs: stats.drivers.get(row.id)?.dnfs ?? 0,
      debug: {
        race: season.ratings.race[row.id] ?? 0,
        qualifying: season.ratings.qualifying[row.id] ?? 0,
        form: season.form.drivers[row.id] ?? 0,
        expected: expected.drivers.get(row.id) ?? 0,
      },
      isPlayer: row.id === playerDriverId,
      markers: markersOf(row.id),
    })),
    constructors: constructorStandings(season, world.points).map((row) => ({
      id: row.id,
      position: row.position,
      name: names.team(row.id),
      points: row.points,
      wins: row.finishes[0] ?? 0,
      poles: stats.teams.get(row.id)?.poles ?? 0,
      podiums: stats.teams.get(row.id)?.podiums ?? 0,
      dnfs: stats.teams.get(row.id)?.dnfs ?? 0,
      debug: {
        race: season.ratings.cars[row.id]?.carRating ?? 0,
        reliability: season.ratings.cars[row.id]?.reliability ?? 0,
        form: season.form.teams[row.id] ?? 0,
        expected: expected.teams.get(row.id) ?? 0,
      },
      isPlayer: row.id === playerTeamId,
    })),
    complete: isSeasonComplete(season),
  };
}
