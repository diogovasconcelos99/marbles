/** Tuning knobs of the race model. */
import { z } from 'zod';

/** How one tyre compound performs at a circuit of the reference tyre stress, 3. */
const compoundBalanceSchema = z
  .strictObject({
    /** The time the compound adds to every lap on fresh tyres, in seconds: 0 for the soft. */
    paceOffsetInSeconds: z.number().min(0),
    /**
     * The time each worn lap adds to every lap after it, before the cliff, in seconds. Lap times
     * grow in a straight line with tyre age, so a stint's lost time grows with its length squared.
     */
    wearInSecondsPerLap: z.number().min(0),
    /** The worn laps after which the tyre falls off its cliff and loses far more each lap. */
    cliffLap: z.number().min(0),
    /** The extra time each worn lap past the cliff adds, on top of the wear, in seconds. */
    dropOffInSecondsPerLap: z.number().min(0),
  })
  .readonly();

/** How lap times are made: pace in seconds, the compounds, and how circuits wear tyres. */
export const tyreBalanceSchema = z
  .strictObject({
    /**
     * The lap time of a car with the top pace on fresh softs, with no noise, in seconds. Every
     * circuit uses it for now: gaps and strategies depend only on the differences between laps.
     */
    referenceLapInSeconds: z.number().positive(),
    /** What one point of race pace is worth on a lap, in seconds. */
    pacePointInSeconds: z.number().min(0),
    /**
     * How much faster tyres wear for each step of tyre stress above 3, as a factor: each step
     * multiplies the wear by it, and each step below 3 divides by it.
     */
    stressWearFactor: z.number().positive(),
    compounds: z
      .strictObject({
        soft: compoundBalanceSchema,
        medium: compoundBalanceSchema,
        hard: compoundBalanceSchema,
      })
      .readonly(),
  })
  .readonly();

/** The rules on tyres and stops. They move to the ruleset when series become data. */
export const pitRulesSchema = z
  .strictObject({
    /**
     * How many different dry compounds a car must use in a dry race, so with 2 every car stops at
     * least once. Wet races can lift it later.
     */
    minimumDryCompounds: z.number().int().min(1),
  })
  .readonly();

/** How AI teams vary their strategies around the fastest plan. */
export const aiStrategyBalanceSchema = z
  .strictObject({
    /**
     * How close to the fastest plan, in seconds over the race, a plan must be for an AI car to
     * pick it: the closer, the likelier. 0 puts every car on the fastest plan.
     */
    planWindowInSeconds: z.number().min(0),
    /**
     * The most laps an AI car moves each of its stops from the plan's lap, earlier or later, at
     * random. 0 keeps every stop on its planned lap.
     */
    maxStopLapShift: z.number().int().min(0),
  })
  .readonly();

/** Where cars stand when the race state starts them off the grid. */
export const startBalanceSchema = z
  .strictObject({
    /** How far each grid slot starts behind the one ahead of it, in seconds: pole starts at 0. */
    gapInSecondsPerGridSlot: z.number().min(0),
  })
  .readonly();

/** When a car in the race state gets past the one ahead, and what happens when it cannot. */
export const overtakingBalanceSchema = z
  .strictObject({
    /** How close behind the car ahead a car must start a lap to try a pass, in seconds. */
    gapThresholdInSeconds: z.number().min(0),
    /** How much quicker than the car ahead a car's lap must be to pass it, in seconds. */
    paceDeltaInSeconds: z.number().min(0),
    /**
     * How far behind the car ahead a car ends a lap when it is held up, unable to pass, in
     * seconds. It keeps the running order the order of race times.
     */
    followingGapInSeconds: z.number().min(0),
  })
  .readonly();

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
  /**
   * The randomness of each lap in the race state, in seconds: the standard deviation of a
   * triangular spread, which never goes beyond about 2.45 times it either way.
   */
  lapNoiseInSeconds: z.number().min(0),
  start: startBalanceSchema,
  overtaking: overtakingBalanceSchema,
  tyres: tyreBalanceSchema,
  pitRules: pitRulesSchema,
  aiStrategy: aiStrategyBalanceSchema,
});

export type RaceBalance = Readonly<z.infer<typeof raceBalanceSchema>>;
export type TyreBalance = z.infer<typeof tyreBalanceSchema>;
export type AiStrategyBalance = z.infer<typeof aiStrategyBalanceSchema>;
export type OvertakingBalance = z.infer<typeof overtakingBalanceSchema>;
