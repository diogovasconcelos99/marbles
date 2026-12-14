import { isActive, isSeasonComplete, type Career, type Season } from '../engine';
import { namesOf } from './names';

export interface PlayerSeat {
  readonly driverName: string;
  /** The player's team that season. Null if they had no seat: a free agent, or retired. */
  readonly teamName: string | null;
  /**
   * The last season before the player retired, if they retired after this season or an earlier
   * one. Null otherwise, also for a season before they retired.
   */
  readonly retiredAfter: number | null;
  /** True for the current season once it is complete, until the player retires. */
  readonly canRetire: boolean;
}

/**
 * The player's driver and where they stand in a season of the career, the current one by default:
 * racing for a team, without a seat, or retired, and whether they may retire now.
 */
export function playerSeat(career: Career, season: Season = career.season): PlayerSeat {
  const names = namesOf({ world: career.world, season });
  const driver = career.world.drivers.find(({ id }) => id === career.playerDriverId);
  const retiredAfter = driver?.retiredAfter;
  return {
    driverName: names.driver(career.playerDriverId),
    teamName: names.teamOfDriver(career.playerDriverId) || null,
    retiredAfter: retiredAfter !== undefined && retiredAfter <= season.year ? retiredAfter : null,
    canRetire:
      season === career.season &&
      isSeasonComplete(season) &&
      driver !== undefined &&
      isActive(driver),
  };
}
