/** The team and the car it builds. */
import { z } from 'zod';
import { idSchema, nameSchema, ratingSchema, reliabilitySchema } from '../shared';

export const teamSchema = z
  .strictObject({
    id: idSchema,
    name: nameSchema,
    carRating: ratingSchema,
    /**
     * Probability that one of the team's cars finishes a race without a mechanical failure. The
     * seed data takes it from the team's 2026 Grands Prix in F1DB: the share of its entries that
     * did not end in a mechanical retirement or a mechanical non-start, whether classified or not.
     * Crashes do not count.
     */
    reliability: reliabilitySchema,
  })
  .readonly();

export type Team = z.infer<typeof teamSchema>;
