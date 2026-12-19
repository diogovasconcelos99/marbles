/** The team and the car it builds. */
import { z } from 'zod';
import { idSchema, nameSchema, ratingSchema, reliabilitySchema } from '../shared';

export const teamSchema = z
  .strictObject({
    id: idSchema,
    name: nameSchema,
    carRating: ratingSchema,
    /** Probability that one of the team's cars finishes a race without a mechanical failure. */
    reliability: reliabilitySchema,
  })
  .readonly();

export type Team = z.infer<typeof teamSchema>;
