import { ageIn, isActive, noDriverStats, type Career, type RetirementReason } from '../engine';
import { namesOf } from './names';
import { statsOf } from './statsView';

export interface RetiredDriverRow {
  readonly driverId: string;
  readonly name: string;
  readonly nationality: string;
  /** The last season the driver raced. */
  readonly retiredAfter: number;
  /** Why they retired: the age roll after a season, or too many winters without a seat. */
  readonly reason: RetirementReason;
  /** The driver's age in that last season. */
  readonly age: number;
  /** The team of their last season in the career. Empty if they never raced in it. */
  readonly lastTeamId: string;
  readonly lastTeamName: string;
  /** Debug: the race and qualifying pace they last raced with. */
  readonly racePace: number;
  readonly qualifyingPace: number;
  /** Career totals, counting the career's seasons only. */
  readonly seasons: number;
  readonly starts: number;
  readonly wins: number;
  readonly podiums: number;
  readonly poles: number;
  readonly titles: number;
}

/** Every retired driver, the most recent retirements first, then by name. */
export function retiredDriversView(career: Career): RetiredDriverRow[] {
  const stats = statsOf(career);
  const names = namesOf(career);

  return career.world.drivers
    .flatMap((driver) => {
      const { retiredAfter, retirementReason } = driver;
      if (isActive(driver) || retiredAfter === undefined || retirementReason === undefined) {
        return [];
      }
      const totals = stats.drivers.get(driver.id) ?? noDriverStats(driver.id);
      const lastTeamId = totals.bySeason.at(-1)?.teamId ?? '';
      return [
        {
          driverId: driver.id,
          name: driver.name,
          nationality: driver.nationality,
          retiredAfter,
          reason: retirementReason,
          age: ageIn(driver, retiredAfter),
          lastTeamId,
          lastTeamName: lastTeamId ? names.team(lastTeamId) : '',
          racePace: driver.racePace,
          qualifyingPace: driver.qualifyingPace,
          seasons: totals.seasons,
          starts: totals.starts,
          wins: totals.wins,
          podiums: totals.podiums,
          poles: totals.poles,
          titles: totals.titles,
        },
      ];
    })
    .sort((a, b) => b.retiredAfter - a.retiredAfter || a.name.localeCompare(b.name));
}
