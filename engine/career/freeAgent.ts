/**
 * The free-agent pool during a season: every active driver in the world who is not on the grid.
 * They are the drivers who sat the season out and the prospects who have not been signed yet.
 * Drivers whose contract ends with this season join it in the winter.
 */
import { isActive, type Driver } from '../driver';
import { ratedPace, seatlessWintersLeft } from '../market';
import { lastSeasonsRaced, teamOfDriver } from '../season';
import { compareIds } from '../shared';
import { careerSeason, careerSeasons, careerStartYear, type Career } from './career';

export interface FreeAgent {
  readonly driver: Driver;
  /** The last season of the career the driver raced. Undefined if they never raced in it. */
  readonly lastSeason: number | undefined;
  /** The team they raced for in `lastSeason`. */
  readonly lastTeamId: string | undefined;
  /** The overall pace teams rate the driver at, as `ratedPace` gives it for the current season. */
  readonly ratedPace: number;
  /**
   * Winters in a row the driver may still go unsigned, the coming one included, before they
   * retire or, as a prospect who never raced, leave the world.
   */
  readonly seatlessWintersLeft: number;
}

/** The career's free agents, best rated first, ties by id. */
export function freeAgentsOf(career: Career): FreeAgent[] {
  const { world, season } = career;
  const entered = new Set(season.entries.map((entry) => entry.driverId));
  const lastRaced = lastSeasonsRaced(careerSeasons(career));
  const startYear = careerStartYear(career);
  const nextYear = season.year + 1;

  return world.drivers
    .filter((driver) => isActive(driver) && !entered.has(driver.id))
    .map((driver) => {
      const lastSeason = lastRaced.get(driver.id);
      const raced = lastSeason === undefined ? undefined : careerSeason(career, lastSeason);
      return {
        driver,
        lastSeason,
        lastTeamId: raced && teamOfDriver(raced, driver.id),
        ratedPace: ratedPace(world.balance, driver, season.year),
        seatlessWintersLeft: seatlessWintersLeft(
          world.balance.market,
          driver,
          lastSeason,
          nextYear,
          startYear,
        ),
      };
    })
    .sort((a, b) => b.ratedPace - a.ratedPace || compareIds(a.driver.id, b.driver.id));
}
