import type { Career } from '../engine';
import { namesOf } from './names';

/** Names of the player's driver and team. */
export function playerSeat(career: Career) {
  const names = namesOf(career);
  return {
    driverName: names.driver(career.playerDriverId),
    teamName: names.teamOfDriver(career.playerDriverId),
  };
}
