import { constructorStandings, driverStandings, isSeasonComplete, type Career } from '../engine';
import { namesOf } from './names';

export interface StandingRow {
  readonly id: string;
  readonly position: number;
  readonly name: string;
  /** The driver's team. Absent in the constructors' table. */
  readonly teamName?: string;
  readonly points: number;
  readonly wins: number;
  /** The player's driver, or the player's team in the constructors' table. */
  readonly isPlayer: boolean;
}

export interface StandingsView {
  readonly drivers: readonly StandingRow[];
  readonly constructors: readonly StandingRow[];
  /** Set once every race is run: the leaders are then the champions. */
  readonly complete: boolean;
}

export function standingsView(career: Career): StandingsView {
  const { playerDriverId, world, season } = career;
  const names = namesOf(career);
  const playerTeamId = season.entries.find((e) => e.driverId === playerDriverId)?.teamId;

  return {
    drivers: driverStandings(season, world.points).map((row) => ({
      id: row.id,
      position: row.position,
      name: names.driver(row.id),
      teamName: names.teamOfDriver(row.id),
      points: row.points,
      wins: row.finishes[0] ?? 0,
      isPlayer: row.id === playerDriverId,
    })),
    constructors: constructorStandings(season, world.points).map((row) => ({
      id: row.id,
      position: row.position,
      name: names.team(row.id),
      points: row.points,
      wins: row.finishes[0] ?? 0,
      isPlayer: row.id === playerTeamId,
    })),
    complete: isSeasonComplete(season),
  };
}
