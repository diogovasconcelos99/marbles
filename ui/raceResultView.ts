import type { Career } from '../engine';
import { namesOf } from './names';

export interface ResultRow {
  /** Null for a car that did not finish. */
  readonly position: number | null;
  readonly driverId: string;
  readonly driverName: string;
  readonly teamId: string;
  readonly teamName: string;
  readonly points: number;
  readonly isPlayer: boolean;
}

export interface RaceResultView {
  readonly circuitName: string;
  readonly country: string;
  /** 1-based. */
  readonly round: number;
  readonly rounds: number;
  /** Finishers in order, then retirements. */
  readonly rows: readonly ResultRow[];
}

/** A race of the current season, by its 1-based round. Null if that round has not been run. */
export function raceResultView(
  { playerDriverId, world, season }: Career,
  round: number,
): RaceResultView | null {
  const result = round >= 1 ? season.results[round - 1] : undefined;
  if (!result) return null;

  const names = namesOf({ world, season });
  const row = (
    entry: { driverId: string; teamId: string },
    position: number | null,
  ): ResultRow => ({
    position,
    driverId: entry.driverId,
    driverName: names.driver(entry.driverId),
    teamId: entry.teamId,
    teamName: names.team(entry.teamId),
    points: position === null ? 0 : (world.points.race[position - 1] ?? 0),
    isPlayer: entry.driverId === playerDriverId,
  });

  return {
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

/** The latest race of the career, ready to display. Null before the first race. */
export function latestRaceResult(career: Career): RaceResultView | null {
  return raceResultView(career, career.season.results.length);
}
