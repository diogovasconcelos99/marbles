import {
  ageIn,
  careerStartYear,
  isActive,
  isProspect,
  noDriverStats,
  type Career,
  type Driver,
} from '../../../engine';
import { careerTotalsOf, type CareerTotals } from '../../shared/careerTotals';
import { namesOf } from '../../shared/names';
import { compareNames } from '../../shared/sorting';
import { statsOf } from '../../shared/statsCache';

/** A rookie, with their career totals (see CareerTotals). */
export interface RookieRow extends CareerTotals {
  readonly driverId: string;
  readonly name: string;
  readonly nationality: string;
  /** The first season raced. Null for a prospect still waiting for a seat. */
  readonly debutYear: number | null;
  /** For a driver who joined as a prospect, the season they joined the pool for. Null otherwise. */
  readonly prospectSince: number | null;
  /** Age in the debut season, or in the current one while still waiting. */
  readonly age: number;
  /** The team of the debut season. Empty while still waiting. */
  readonly debutTeamId: string;
  readonly debutTeamName: string;
  /** Debug: the race and qualifying pace they debuted with, or have now while still waiting. */
  readonly racePace: number;
  readonly qualifyingPace: number;
  /** The last season before they retired, once retired. */
  readonly retiredAfter: number | null;
}

/**
 * Every driver who debuted during the career, its first season included, and every prospect still
 * waiting for a seat. Waiting prospects come first, newest first; then debuts, newest first; ties
 * by name.
 */
export function rookiesView(career: Career): RookieRow[] {
  const stats = statsOf(career);
  const names = namesOf(career);
  const firstYear = careerStartYear(career);
  const waiting = (driver: Driver) => isProspect(driver) && isActive(driver);
  const debutedInCareer = (driver: Driver) =>
    driver.debutYear !== undefined && driver.debutYear >= firstYear;

  return career.world.drivers
    .filter((driver) => waiting(driver) || debutedInCareer(driver))
    .map((driver) => {
      const totals = stats.drivers.get(driver.id) ?? noDriverStats(driver.id);
      const debut = totals.bySeason[0];
      const debutTeamId = debut?.teamId ?? '';
      return {
        driverId: driver.id,
        name: driver.name,
        nationality: driver.nationality,
        debutYear: driver.debutYear ?? null,
        prospectSince: driver.prospectSince ?? null,
        age: ageIn(driver, driver.debutYear ?? career.season.year),
        debutTeamId,
        debutTeamName: debutTeamId ? names.team(debutTeamId) : '',
        racePace: debut?.racePace ?? driver.racePace,
        qualifyingPace: debut?.qualifyingPace ?? driver.qualifyingPace,
        ...careerTotalsOf(totals),
        retiredAfter: driver.retiredAfter ?? null,
      };
    })
    .sort(
      (a, b) =>
        Number(b.debutYear === null) - Number(a.debutYear === null) ||
        (b.debutYear ?? b.prospectSince ?? 0) - (a.debutYear ?? a.prospectSince ?? 0) ||
        compareNames(a.name, b.name),
    );
}
