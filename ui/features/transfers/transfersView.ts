import { ageIn, careerSeason, type Career, type DriverSeason } from '../../../engine';
import { carRankIn } from '../../shared/carRank';
import { namesOf } from '../../shared/names';
import { compareNames } from '../../shared/sorting';
import { statsOf } from '../../shared/statsCache';

export interface TransferRow {
  readonly driverId: string;
  readonly name: string;
  readonly nationality: string;
  /** The season raced for the new team. */
  readonly year: number;
  /** The driver's age that season. */
  readonly age: number;
  /** Titles won in the career, for the champion marker. */
  readonly titles: number;
  /** The team last raced for before the move, and that season. */
  readonly fromTeamId: string;
  readonly fromTeamName: string;
  readonly fromYear: number;
  /** Seasons sat out without a seat between the two teams. 0 for a move straight across. */
  readonly seasonsOut: number;
  readonly toTeamId: string;
  readonly toTeamName: string;
  /** Debug: each car's rating in its season, and where it ranked then, 1 for the fastest. */
  readonly fromCarRating: number;
  readonly fromCarRank: number;
  readonly toCarRating: number;
  readonly toCarRank: number;
  /** The driver the player played as. */
  readonly isPlayer: boolean;
}

/**
 * Every team change in the career: a driver racing for a different team than the one they last
 * raced for, after a year or more out included. Debuts and renewals are not transfers. The most
 * recent seasons first, then by name.
 */
export function transfersView(career: Career): TransferRow[] {
  const stats = statsOf(career);
  const names = namesOf(career);
  const carOf = (line: DriverSeason) => {
    const season = careerSeason(career, line.year);
    const carRating = season?.ratings.cars[line.teamId]?.carRating ?? 0;
    return { carRating, carRank: carRankIn(season, carRating) };
  };

  return career.world.drivers
    .flatMap((driver) => {
      const totals = stats.drivers.get(driver.id);
      if (!totals) return [];
      return totals.bySeason.flatMap((line, index): TransferRow[] => {
        const previous = totals.bySeason[index - 1];
        if (!previous || previous.teamId === line.teamId) return [];
        const fromCar = carOf(previous);
        const toCar = carOf(line);
        return [
          {
            driverId: driver.id,
            name: driver.name,
            nationality: driver.nationality,
            year: line.year,
            age: ageIn(driver, line.year),
            titles: totals.titles,
            fromTeamId: previous.teamId,
            fromTeamName: names.team(previous.teamId),
            fromYear: previous.year,
            seasonsOut: line.year - previous.year - 1,
            toTeamId: line.teamId,
            toTeamName: names.team(line.teamId),
            fromCarRating: fromCar.carRating,
            fromCarRank: fromCar.carRank,
            toCarRating: toCar.carRating,
            toCarRank: toCar.carRank,
            isPlayer: driver.id === career.playerDriverId,
          },
        ];
      });
    })
    .sort((a, b) => b.year - a.year || compareNames(a.name, b.name));
}
