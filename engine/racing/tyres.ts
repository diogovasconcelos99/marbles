/**
 * The tyre model: how a car's pace, its compound and the age of its tyres make a lap time. Nothing
 * in a season uses it yet: the race state builds on it.
 */
import { integerPower, MAX_RATING } from '../shared';
import type { TyreBalance } from './balance';
import type { TyreCompound } from './schema';

/** The tyre stress the compound values are written for: its wear multiplier is 1. */
export const REFERENCE_TYRE_STRESS = 3;

export interface LapInput {
  /** The car's race pace, in rating points: higher is faster. */
  readonly pace: number;
  readonly compound: TyreCompound;
  /** The laps the set has already done: 0 on the first lap of a fresh set. */
  readonly tyreAge: number;
  /**
   * How fast the circuit wears tyres, from `wearMultiplier`: 1 at the reference tyre stress. The
   * caller works it out once for the circuit rather than on every lap.
   */
  readonly circuitWearMultiplier: number;
  /** This lap's randomness, in seconds, drawn by the caller. */
  readonly noise: number;
}

/**
 * How fast tyres wear at a circuit, against one of the reference tyre stress: each step of stress
 * above it multiplies the wear by `stressWearFactor`, and each step below divides by it.
 */
export function wearMultiplier(
  tyreStress: number,
  tyres: Pick<TyreBalance, 'stressWearFactor'>,
): number {
  return integerPower(tyres.stressWearFactor, tyreStress - REFERENCE_TYRE_STRESS);
}

/**
 * One lap's time, in seconds. A car with the top pace on fresh softs and no noise laps in
 * `referenceLapInSeconds`, and everything else adds to it: the pace it lacks, its compound, and its
 * tyre wear. Wear counts in worn laps, the tyre age stretched by the circuit's wear multiplier, so a
 * circuit that is harder on tyres both wears them faster and brings their cliff sooner.
 */
export function lapTime(
  { pace, compound, tyreAge, circuitWearMultiplier, noise }: LapInput,
  tyres: TyreBalance,
): number {
  const { paceOffsetInSeconds, wearInSecondsPerLap, cliffLap, dropOffInSecondsPerLap } =
    tyres.compounds[compound];
  const wornLaps = tyreAge * circuitWearMultiplier;
  const lapsPastCliff = Math.max(0, wornLaps - cliffLap);
  return (
    tyres.referenceLapInSeconds +
    tyres.pacePointInSeconds * (MAX_RATING - pace) +
    paceOffsetInSeconds +
    wearInSecondsPerLap * wornLaps +
    dropOffInSecondsPerLap * lapsPastCliff +
    noise
  );
}
