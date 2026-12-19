import {
  stintsOf,
  strategyOfCode,
  type Career,
  type Season,
  type Strategy,
  type TyreCompound,
} from '../../../engine';
import { gapToLeader, NO_VALUE } from '../../shared/format';
import { namesOf } from '../../shared/names';

/** How the stint line names each compound. */
const COMPOUND_LETTERS: Readonly<Record<TyreCompound, string>> = {
  soft: 'S',
  medium: 'M',
  hard: 'H',
};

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
  /**
   * The car's stints, as each compound's letter and the laps completed on it: "S 26 · M 32".
   * NO_VALUE for a result recorded before stints were kept.
   */
  readonly tyres: string;
  /**
   * The race distance for the winner ("58 laps"), the gap to the winner for the other finishers
   * ("+12.3 s"), and the lap a retired car broke down on ("Lap 34"). NO_VALUE for a result
   * recorded before gaps were kept.
   */
  readonly gap: string;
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
  const laps = world.circuits.find((circuit) => circuit.id === result.circuitId)?.laps;
  if (laps === undefined) throw new RangeError(`The world has no circuit ${result.circuitId}`);
  /* Results recorded before qualifying failures were kept have none. */
  const withoutTime = new Set((result.qualifyingFailures ?? []).map((car) => car.driverId));
  /* Results recorded before the details were kept have none: their stints and gaps read NO_VALUE. */
  const { details } = result;

  /*
   * A car by its place in the result's lists (the classified cars, then the retired ones), the
   * order the details follow. `position` is null for a retired car.
   */
  const row = (
    entry: { driverId: string; teamId: string },
    indexInResult: number,
    position: number | null,
  ): ResultRow => {
    const grid = result.grid.findIndex((car) => car.driverId === entry.driverId) + 1;
    const retiredOnLap =
      position === null
        ? details?.retiredOnLaps[indexInResult - result.classified.length]
        : undefined;
    const code = details?.strategyCodes[indexInResult];
    const gapInSeconds =
      position === null ? undefined : details?.gapsToLeaderInSeconds[indexInResult];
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
      tyres:
        code === undefined
          ? NO_VALUE
          : stintLine(strategyOfCode(code), retiredOnLap === undefined ? laps : retiredOnLap - 1),
      gap: gapCell({ position, retiredOnLap, gapInSeconds, laps }),
    };
  };

  return {
    year: season.year,
    circuitName: names.circuit(result.circuitId),
    country: names.circuitCountry(result.circuitId),
    round,
    rounds: season.calendar.length,
    rows: [
      ...result.classified.map((entry, index) => row(entry, index, index + 1)),
      ...result.retired.map((entry, index) => row(entry, result.classified.length + index, null)),
    ],
  };
}

/* A strategy raced over `lapsCompleted` laps as its stints: "S 26 · M 32". */
function stintLine(strategy: Strategy, lapsCompleted: number): string {
  return stintsOf(strategy, lapsCompleted)
    .map(({ compound, laps }) => `${COMPOUND_LETTERS[compound]} ${laps}`)
    .join(' · ');
}

/*
 * What the Gap column shows for a car: the lap a retired car broke down on, the race distance for
 * the winner, the gap to the winner for the other finishers, or NO_VALUE when the result has no
 * gaps.
 */
function gapCell({
  position,
  retiredOnLap,
  gapInSeconds,
  laps,
}: {
  readonly position: number | null;
  readonly retiredOnLap: number | undefined;
  readonly gapInSeconds: number | undefined;
  readonly laps: number;
}): string {
  if (retiredOnLap !== undefined) return `Lap ${retiredOnLap}`;
  if (gapInSeconds === undefined) return NO_VALUE;
  return position === 1 ? `${laps} laps` : gapToLeader(gapInSeconds);
}
