/** The seat: a driver's contract with a team. */
import { z } from 'zod';
import { idSchema } from '../shared';

/**
 * One car on the grid of the world, with the driver's contract: the seat is theirs up to and
 * including the season `contractUntil`. Seasons record only the entry.
 */
export const seatSchema = z
  .strictObject({ driverId: idSchema, teamId: idSchema, contractUntil: z.number().int() })
  .readonly();

export type Seat = z.infer<typeof seatSchema>;
