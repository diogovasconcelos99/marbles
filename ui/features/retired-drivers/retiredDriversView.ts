import { ageIn, noDriverStats, type Career, type RetirementReason } from '../../../engine';
import { careerTotalsOf, type CareerTotals } from '../../shared/careerTotals';
import { namesOf } from '../../shared/names';
import { compareNames } from '../../shared/sorting';
import { statsOf } from '../../shared/statsCache';

/** A retired driver, with their career totals (see CareerTotals). */
export interface RetiredDriverRow extends CareerTotals {
  readonly driverId: string;
  readonly name: string;
  readonly nationality: string;
  /** The last season before the driver retired, raced or sat out without a seat. */
  readonly retiredAfter: number;
  /** Why they retired: the age roll after a season, or too many winters without a seat. */
  readonly reason: RetirementReason;
  /** The driver's age in that last season. */
  readonly age: number;
  /**
   * The last season they raced in the career and its team, earlier than `retiredAfter` after
   * seasons without a seat. Null and empty if they never raced in the career.
   */
  readonly lastSeason: number | null;
  readonly lastTeamId: string;
  readonly lastTeamName: string;
  /** Debug: the race and qualifying pace they last raced with. */
  readonly racePace: number;
  readonly qualifyingPace: number;
  /** The driver the player played as. */
  readonly isPlayer: boolean;
}

/** Every retired driver, the most recent retirements first, then by name. */
export function retiredDriversView(career: Career): RetiredDriverRow[] {
  const stats = statsOf(career);
  const names = namesOf(career);

  return career.world.drivers
    .flatMap((driver) => {
      const { retiredAfter, retirementReason } = driver;
      /* A retired driver always has both; checking them narrows the types. */
      if (retiredAfter === undefined || retirementReason === undefined) return [];
      const totals = stats.drivers.get(driver.id) ?? noDriverStats(driver.id);
      const lastRaced = totals.bySeason.at(-1);
      const lastTeamId = lastRaced?.teamId ?? '';
      return [
        {
          driverId: driver.id,
          name: driver.name,
          nationality: driver.nationality,
          retiredAfter,
          reason: retirementReason,
          age: ageIn(driver, retiredAfter),
          lastSeason: lastRaced?.year ?? null,
          lastTeamId,
          lastTeamName: lastTeamId ? names.team(lastTeamId) : '',
          /*
           * The world's paces kept ageing through any seasons sat out before retiring, so take
           * the ones of the last season raced.
           */
          racePace: lastRaced?.racePace ?? driver.racePace,
          qualifyingPace: lastRaced?.qualifyingPace ?? driver.qualifyingPace,
          ...careerTotalsOf(totals),
          isPlayer: driver.id === career.playerDriverId,
        },
      ];
    })
    .sort((a, b) => b.retiredAfter - a.retiredAfter || compareNames(a.name, b.name));
}
