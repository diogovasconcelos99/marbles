/** Tuning knobs of a season. */
import { z } from 'zod';

/* A plain object, not read-only, so the world's balance can spread its fields, like the race model's. */
export const seasonBalanceSchema = z.strictObject({
  /** Standard deviation of the season-long offset of each team and driver, in rating points. */
  seasonForm: z.number().min(0),
});

export type SeasonBalance = Readonly<z.infer<typeof seasonBalanceSchema>>;
