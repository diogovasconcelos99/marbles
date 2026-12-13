import type { Career, Season } from '../engine';
import { namesOf } from './names';

export interface PlayerSeat {
  readonly driverName: string;
  /** The player's team that season. Null if they had no seat: a free agent, or retired. */
  readonly teamName: string | null;
  /** The last season the player raced, if they had retired before the season. Null otherwise. */
  readonly retiredAfter: number | null;
}

/**
 * The player's driver and where they stand in a season of the career, the current one by default:
 * racing for a team, without a seat, or retired.
 */
export function playerSeat(career: Career, season: Season = career.season): PlayerSeat {
  const names = namesOf({ world: career.world, season });
  const driver = career.world.drivers.find(({ id }) => id === career.playerDriverId);
  const retiredAfter = driver?.retiredAfter;
  return {
    driverName: names.driver(career.playerDriverId),
    teamName: names.teamOfDriver(career.playerDriverId) || null,
    retiredAfter: retiredAfter !== undefined && retiredAfter < season.year ? retiredAfter : null,
  };
}
