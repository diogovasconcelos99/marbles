import type { World } from '../engine';

export interface DriverOption {
  readonly driverId: string;
  readonly driverName: string;
  readonly skill: number;
}

export interface TeamOption {
  readonly teamId: string;
  readonly teamName: string;
  readonly carRating: number;
  readonly drivers: readonly DriverOption[];
}

/** The grid grouped by team, in the order the world lists its teams. */
export function teamOptions(world: World): TeamOption[] {
  return world.teams.map((team) => ({
    teamId: team.id,
    teamName: team.name,
    carRating: team.carRating,
    drivers: world.entries
      .filter((entry) => entry.teamId === team.id)
      .flatMap((entry) => world.drivers.filter((driver) => driver.id === entry.driverId))
      .map((driver) => ({ driverId: driver.id, driverName: driver.name, skill: driver.skill })),
  }));
}
