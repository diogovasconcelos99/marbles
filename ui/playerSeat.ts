import type { Career } from '../engine';

/** Names of the player's driver and team. The career schema guarantees that both exist. */
export function playerSeat({ playerDriverId, world, season }: Career) {
  const teamId = season.entries.find((entry) => entry.driverId === playerDriverId)?.teamId;
  return {
    driverName: world.drivers.find((driver) => driver.id === playerDriverId)?.name ?? '',
    teamName: world.teams.find((team) => team.id === teamId)?.name ?? '',
  };
}
