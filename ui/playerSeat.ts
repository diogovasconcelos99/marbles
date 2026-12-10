import type { Career, Season } from '../engine';
import { namesOf } from './names';

/** Names of the player's driver and team in a season of the career, the current one by default. */
export function playerSeat(career: Career, season: Season = career.season) {
  const names = namesOf({ world: career.world, season });
  return {
    driverName: names.driver(career.playerDriverId),
    teamName: names.teamOfDriver(career.playerDriverId),
  };
}
