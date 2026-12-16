/** Tuning knobs of the driver market and its contracts. */
import { z } from 'zod';

/**
 * How AI teams fill their seats each winter. Teams pick in order of car rating, best first,
 * from the free agents: drivers whose contract ended, drivers who sat the last season out
 * and the new prospects.
 */
export const marketBalanceSchema = z
  .strictObject({
    /**
     * Teams judge a candidate by their overall pace (race and qualifying pace averaged)
     * projected this many seasons ahead along the ageing curve while they are still
     * improving, so youth counts, and by their pace now once they are not.
     */
    projectionSeasons: z.number().int().min(0),
    /** Points added to a driver's score by the team they last raced for. */
    loyaltyBonus: z.number().min(0),
    /**
     * A driver whose contract ended at a team that wants to keep them only leaves for a team
     * whose car rating is more than this many points higher.
     */
    switchMargin: z.number().min(0),
    /**
     * Standard deviation of each candidate's random offset in a winter, in pace points, so
     * teams do not read the ratings perfectly. One draw per candidate, shared by every team.
     */
    candidateNoise: z.number().min(0),
    /** New prospects who join the free-agent pool each winter. */
    prospectsPerYear: z.number().int().min(0),
    /**
     * A driver without a seat in this many winters in a row retires. A prospect who has
     * never raced is removed instead.
     */
    seatlessOffSeasonsToRetire: z.number().int().min(1),
  })
  .readonly();

/**
 * How many seasons a contract runs. The expected length grows from 1 with how close the
 * driver's overall pace is to the best on the market, squared so only the very best get long
 * deals, times a bell over age centred on `peakAge`: young and old drivers get short deals.
 */
export const contractBalanceSchema = z
  .strictObject({
    maxYears: z.number().int().min(1),
    /** A driver this many points or more below the best overall pace expects 1 season. */
    skillRange: z.number().positive(),
    peakAge: z.number(),
    /** Standard deviation of the bell over age, in years. */
    ageSpread: z.number().positive(),
    /** Standard deviation of the random offset to the expected length, in seasons. */
    lengthNoise: z.number().min(0),
  })
  .readonly();

export type MarketBalance = z.infer<typeof marketBalanceSchema>;
export type ContractBalance = z.infer<typeof contractBalanceSchema>;
