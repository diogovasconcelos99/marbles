import type { Career, Season } from '../../../engine';
import { namesOf } from '../../shared/names';

export interface ResultRow {
  /** Null for a car that did not finish. */
  readonly position: number | null;
  /** 1-based starting position. */
  readonly grid: number;
  /** Places gained from the grid: positive is gained. Null for a car that did not finish. */
  readonly placesGained: number | null;
  readonly driverId: string;
  readonly driverName: string;
  readonly teamId: string;
  readonly teamName: string;
  readonly points: number;
  readonly isPlayer: boolean;
  /** True when a mechanical failure in qualifying left the car without a time. */
  readonly noQualifyingTime: boolean;
}

export interface RaceResultView {
  readonly year: number;
  readonly circuitName: string;
  readonly country: string;
  /** 1-based. */
  readonly round: number;
  readonly rounds: number;
  /** Finishers in order, then retirements. */
  readonly rows: readonly ResultRow[];
}

/**
 * A race by its 1-based round, in a season of the career (the current one by default). Null if
 * that round has not been run.
 */
export function raceResultView(
  { playerDriverId, world, season: current }: Career,
  round: number,
  season: Season = current,
): RaceResultView | null {
  const result = round >= 1 ? season.results[round - 1] : undefined;
  if (!result) return null;

  const names = namesOf({ world, season });
  /* Results recorded before qualifying failures were kept have none. */
  const withoutTime = new Set((result.qualifyingFailures ?? []).map((car) => car.driverId));
  const row = (entry: { driverId: string; teamId: string }, position: number | null): ResultRow => {
    const grid = result.grid.findIndex((car) => car.driverId === entry.driverId) + 1;
    return {
      position,
      grid,
      placesGained: position === null ? null : grid - position,
      driverId: entry.driverId,
      driverName: names.driver(entry.driverId),
      teamId: entry.teamId,
      teamName: names.team(entry.teamId),
      points: position === null ? 0 : (world.points.race[position - 1] ?? 0),
      isPlayer: entry.driverId === playerDriverId,
      noQualifyingTime: withoutTime.has(entry.driverId),
    };
  };

  return {
    year: season.year,
    circuitName: names.circuit(result.circuitId),
    country: names.circuitCountry(result.circuitId),
    round,
    rounds: season.calendar.length,
    rows: [
      ...result.classified.map((entry, index) => row(entry, index + 1)),
      ...result.retired.map((entry) => row(entry, null)),
    ],
  };
}
