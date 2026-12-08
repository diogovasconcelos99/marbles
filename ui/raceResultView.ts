import type { Career } from '../engine';

export interface ResultRow {
  /** Null for a car that did not finish. */
  readonly position: number | null;
  readonly driverId: string;
  readonly driverName: string;
  readonly teamName: string;
  readonly points: number;
  readonly isPlayer: boolean;
}

export interface RaceResultView {
  readonly circuitName: string;
  /** 1-based. */
  readonly round: number;
  readonly rounds: number;
  /** Finishers in order, then retirements. */
  readonly rows: readonly ResultRow[];
}

/** The latest race of the career, ready to display. Null before the first race. */
export function latestRaceResult({ playerDriverId, world, season }: Career): RaceResultView | null {
  const result = season.results.at(-1);
  if (!result) return null;

  const nameOf = (items: readonly { id: string; name: string }[], id: string) =>
    items.find((item) => item.id === id)?.name ?? id;
  const row = (
    entry: { driverId: string; teamId: string },
    position: number | null,
  ): ResultRow => ({
    position,
    driverId: entry.driverId,
    driverName: nameOf(world.drivers, entry.driverId),
    teamName: nameOf(world.teams, entry.teamId),
    points: position === null ? 0 : (world.points.race[position - 1] ?? 0),
    isPlayer: entry.driverId === playerDriverId,
  });

  return {
    circuitName: nameOf(world.circuits, result.circuitId),
    round: season.results.length,
    rounds: season.calendar.length,
    rows: [
      ...result.classified.map((entry, index) => row(entry, index + 1)),
      ...result.retired.map((entry) => row(entry, null)),
    ],
  };
}
