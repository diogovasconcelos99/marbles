/** Tuning knobs of car development. */
import { z } from 'zod';
import { MAX_RATING } from '../shared';

/** How car ratings change between seasons. */
export const developmentBalanceSchema = z
  .strictObject({
    /** Standard deviation of a car rating's random change in an ordinary winter, in rating points. */
    yearlySwing: z.number().min(0),
    /** The same, in a winter before new regulations, when the order shuffles more. */
    regulationSwing: z.number().min(0),
    /** The first season raced under new regulations, then every `regulationEvery` years. */
    firstRegulationYear: z.number().int(),
    regulationEvery: z.number().int().min(1),
    /**
     * The share of its gap to the top rating every car closes in an ordinary winter. Worse
     * cars have more to close, so they gain more and the field tightens until new rules.
     */
    catchUpRate: z.number().min(0).max(1),
    /** The field's average rating in the first season under new regulations. */
    newRegulationsAverage: z.number().min(0).max(MAX_RATING),
    /**
     * Standard deviation of car ratings across the field in the first season under new
     * regulations, before catching up tightens it again.
     */
    newRegulationsSpread: z.number().min(0),
    /**
     * No car starts new regulations above this, so even the best car of a new set has room
     * to develop. Cars spread past it are trimmed down to it.
     */
    newRegulationsMaxRating: z.number().int().min(0).max(MAX_RATING),
    /** No car rating falls below this. */
    minCarRating: z.number().int().min(0).max(MAX_RATING),
  })
  .refine(
    ({ minCarRating, newRegulationsMaxRating }) => minCarRating <= newRegulationsMaxRating,
    'minCarRating must not be above newRegulationsMaxRating',
  )
  .readonly();

export type DevelopmentBalance = z.infer<typeof developmentBalanceSchema>;
