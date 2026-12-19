/** A car's race as stints: the laps it ran on each set of tyres. */
import type { Strategy, TyreCompound } from './schema';

/** The laps a car ran on one set of tyres. */
export interface Stint {
  readonly compound: TyreCompound;
  /** The laps completed on the set: a stop's in-lap counts for the set it ends. */
  readonly laps: number;
}

/**
 * The stints of a strategy raced over `lapsCompleted` laps: one for the starting compound and one
 * for each stop. Each stint runs to its stop's in-lap, and the last one to `lapsCompleted`, so a
 * car that broke down on the lap after a stop ends on a stint of 0 laps. Throws when a stop comes
 * after `lapsCompleted` or not after the stop before it.
 */
export function stintsOf({ startingCompound, stops }: Strategy, lapsCompleted: number): Stint[] {
  const stints: Stint[] = [];
  let compound = startingCompound;
  let lapsBefore = 0;
  for (const stop of stops) {
    if (stop.lap <= lapsBefore || stop.lap > lapsCompleted) {
      throw new RangeError(`A stop on lap ${stop.lap} does not fit ${lapsCompleted} laps in order`);
    }
    stints.push({ compound, laps: stop.lap - lapsBefore });
    compound = stop.compound;
    lapsBefore = stop.lap;
  }
  stints.push({ compound, laps: lapsCompleted - lapsBefore });
  return stints;
}
