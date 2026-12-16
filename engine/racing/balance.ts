/** Tuning knobs of the race model. */
import { z } from 'zod';

/*
 * A plain object, not read-only, so the world's balance can spread its fields: they sit at the top
 * level of balance.json.
 */
export const raceBalanceSchema = z.strictObject({
  /** How much car rating and driver skill count towards race pace. Must add up to 1. */
  weights: z
    .strictObject({ car: z.number().min(0).max(1), driver: z.number().min(0).max(1) })
    .refine(({ car, driver }) => Math.abs(car + driver - 1) < 1e-9, 'Weights must add up to 1')
    .readonly(),
  /** Standard deviation of the per-race randomness, in rating points. */
  raceNoise: z.number().min(0),
  /** Standard deviation of the randomness of a qualifying lap, in rating points. */
  qualifyingNoise: z.number().min(0),
  /**
   * A car's chance of failing to set a qualifying time, as a share of its chance of failing in
   * the race: qualifying is much shorter. 1 makes them equal.
   */
  qualifyingFailureShare: z.number().min(0).max(1),
  /**
   * How much faster than the car ahead a car must be in the race to pass it, in pace points.
   * Cars closer than this keep their grid order, so qualifying matters.
   */
  overtakingMargin: z.number().min(0),
});

export type RaceBalance = Readonly<z.infer<typeof raceBalanceSchema>>;
