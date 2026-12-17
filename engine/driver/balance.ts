/** Tuning knobs of the driver lifecycle: ageing, retirement and new prospects. */
import { z } from 'zod';
import { MAX_RATING } from '../shared';

/**
 * How driver skill changes with age between seasons. The expected change follows two
 * parabolas: gains shrink from `growthAtReferenceAge` at `growthReferenceAge` to nothing at
 * `peakFromAge`, skill holds until `declineFromAge`, then losses grow to
 * `declineAtReferenceAge` at `declineReferenceAge` and keep growing after it.
 */
export const ageingBalanceSchema = z
  .strictObject({
    growthReferenceAge: z.number().int(),
    /** Expected gain at `growthReferenceAge`, in skill points per year. */
    growthAtReferenceAge: z.number().min(0),
    /** The first age with no expected change. */
    peakFromAge: z.number().int(),
    /** The last age with no expected change. */
    declineFromAge: z.number().int(),
    declineReferenceAge: z.number().int(),
    /** Expected loss at `declineReferenceAge`, in skill points per year, as a positive number. */
    declineAtReferenceAge: z.number().min(0),
    /**
     * Gains scale with the gap to the top rating: a young driver this many points below it
     * gains exactly the curve's change, one further below gains more and one closer gains
     * less, by (top rating - skill) / growthReferenceGap.
     */
    growthReferenceGap: z.number().positive(),
  })
  .refine(
    (a) =>
      a.growthReferenceAge < a.peakFromAge &&
      a.peakFromAge <= a.declineFromAge &&
      a.declineFromAge < a.declineReferenceAge,
    'Ageing ages must run growth reference < peak <= decline < decline reference',
  )
  .readonly();

/**
 * When drivers retire, the player's included, decided after each season by the age they raced
 * it at.
 */
export const retirementBalanceSchema = z
  .strictObject({
    /**
     * The base chance of retiring after a season raced at a given age is a parabola: nothing
     * at `fromAge` and younger, `chanceAtReferenceAge` at `referenceAge`, growing with the
     * square of the years past `fromAge`.
     */
    fromAge: z.number().int(),
    referenceAge: z.number().int(),
    chanceAtReferenceAge: z.number().min(0).max(1),
    /** Drivers this old or older always retire. */
    alwaysFromAge: z.number().int(),
    /**
     * Every this many points of overall pace (race and qualifying pace averaged) above the
     * grid's average halves the chance, and every this many below doubles it, so good drivers
     * race on for longer.
     */
    skillHalvingGap: z.number().positive(),
    /** No driver younger than `alwaysFromAge` retires with a higher chance than this. */
    maxChance: z.number().min(0).max(1),
  })
  .refine(
    ({ fromAge, referenceAge, alwaysFromAge }) =>
      fromAge < referenceAge && referenceAge < alwaysFromAge,
    'Retirement ages must run fromAge < referenceAge < alwaysFromAge',
  )
  .readonly();

/** New drivers who join the free-agent pool as prospects each winter. */
export const rookieBalanceSchema = z
  .strictObject({
    /**
     * Prospects arrive at any age from `youngestAge` to `oldestAge`. The odds rise in a straight
     * line with age, from 1 at the youngest to `oldestAgeOdds` at the oldest.
     */
    youngestAge: z.number().int(),
    oldestAge: z.number().int(),
    oldestAgeOdds: z.number().positive(),
    /**
     * Race pace on arrival is normally distributed with this average and spread (standard
     * deviation), whatever the age. From then on prospects age like everyone else, so the
     * younger they arrive, the more they grow.
     */
    racePaceAverage: z.number().min(0).max(MAX_RATING),
    racePaceSpread: z.number().min(0),
    /**
     * The highest race pace a prospect can arrive with: a draw above it arrives at it, so even an
     * exceptional rookie still has growing to do.
     */
    maxRacePace: z.number().min(0).max(MAX_RATING),
    /** Qualifying pace is race pace plus or minus up to this much, uniformly. */
    qualifyingPaceOffset: z.number().min(0),
  })
  .refine(
    ({ youngestAge, oldestAge }) => youngestAge <= oldestAge,
    'youngestAge must not be above oldestAge',
  )
  .readonly();

export type AgeingBalance = z.infer<typeof ageingBalanceSchema>;
export type RetirementBalance = z.infer<typeof retirementBalanceSchema>;
export type RookieBalance = z.infer<typeof rookieBalanceSchema>;
