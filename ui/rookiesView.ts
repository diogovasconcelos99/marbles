import {
  ageIn,
  careerSeasons,
  isActive,
  isProspect,
  noDriverStats,
  type Career,
  type Driver,
} from '../engine';
import { namesOf } from './names';
import { statsOf } from './statsCache';

export interface RookieRow {
  readonly driverId: string;
  readonly name: string;
  readonly nationality: string;
  /** The first season raced. Null for a prospect still waiting for a seat. */
  readonly debutYear: number | null;
  /** For a generated driver, the season they joined the pool for. Null for seed drivers. */
  readonly prospectSince: number | null;
  /** Age in the debut season, or in the current one while still waiting. */
  readonly age: number;
  /** The team of the debut season. Empty while still waiting. */
  readonly debutTeamId: string;
  readonly debutTeamName: string;
  /** Debug: the race and qualifying pace they debuted with, or have now while still waiting. */
  readonly racePace: number;
  readonly qualifyingPace: number;
  /** Career totals, counting the career's seasons only. */
  readonly seasons: number;
  readonly starts: number;
  readonly wins: number;
  readonly podiums: number;
  readonly poles: number;
  readonly titles: number;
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
  const firstYear = careerSeasons(career)[0]?.year ?? career.season.year;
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
        seasons: totals.seasons,
        starts: totals.starts,
        wins: totals.wins,
        podiums: totals.podiums,
        poles: totals.poles,
        titles: totals.titles,
        retiredAfter: driver.retiredAfter ?? null,
      };
    })
    .sort(
      (a, b) =>
        Number(b.debutYear === null) - Number(a.debutYear === null) ||
        (b.debutYear ?? b.prospectSince ?? 0) - (a.debutYear ?? a.prospectSince ?? 0) ||
        a.name.localeCompare(b.name),
    );
}
