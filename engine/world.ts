/** The static data a season is built from, with the cross-reference checks between its parts. */
import { z } from 'zod';
import { circuitSchema, driverSchema, entrySchema, teamSchema } from './domain';

/** Tuning knobs of the race model. */
export const balanceSchema = z
  .strictObject({
    /** How much car rating and driver skill count towards race pace. Must add up to 1. */
    weights: z
      .strictObject({ car: z.number().min(0).max(1), driver: z.number().min(0).max(1) })
      .refine(({ car, driver }) => Math.abs(car + driver - 1) < 1e-9, 'Weights must add up to 1')
      .readonly(),
    /** Standard deviation of the per-race randomness, in rating points. */
    raceNoise: z.number().min(0),
    /** Standard deviation of the season-long offset of each team and driver, in rating points. */
    seasonForm: z.number().min(0),
    /** How car ratings change between seasons. */
    development: z
      .strictObject({
        /** Standard deviation of a car rating's change in an ordinary winter, in rating points. */
        yearlySwing: z.number().min(0),
        /** The same, in a winter before new regulations, when the order shuffles more. */
        regulationSwing: z.number().min(0),
        /** The first season raced under new regulations, then every `regulationEvery` years. */
        firstRegulationYear: z.number().int(),
        regulationEvery: z.number().int().min(1),
        /**
         * Standard deviation of car ratings across the field, restored every winter so the gap
         * between the front and the back of the grid stays the same over the decades.
         */
        carSpread: z.number().min(0),
        /** Car ratings stay within this range, which must contain the starting field. */
        minCarRating: z.number().int().min(0).max(100),
        maxCarRating: z.number().int().min(0).max(100),
      })
      .refine((d) => d.minCarRating <= d.maxCarRating, 'minCarRating is above maxCarRating')
      .readonly(),
  })
  .readonly();

export const pointsSchema = z
  .strictObject({
    /** Points by finishing position: index 0 is the winner. Later positions score nothing. */
    race: z
      .array(z.number().int().min(0))
      .min(1)
      .refine(
        (table) => table.every((value, i) => i === 0 || value <= (table[i - 1] ?? 0)),
        'A lower position cannot score more than a higher one',
      )
      .readonly(),
  })
  .readonly();

export const worldSchema = z
  .strictObject({
    teams: z.array(teamSchema).min(1).readonly(),
    drivers: z.array(driverSchema).min(1).readonly(),
    circuits: z.array(circuitSchema).min(1).readonly(),
    /** Starting grid line-up. */
    entries: z.array(entrySchema).min(1).readonly(),
    balance: balanceSchema,
    points: pointsSchema,
  })
  .superRefine((world, ctx) => {
    const report = (message: string, path: PropertyKey[]) =>
      ctx.addIssue({ code: 'custom', message, path });

    const uniqueIds = (key: 'teams' | 'drivers' | 'circuits') => {
      const ids = new Set(world[key].map((item) => item.id));
      if (ids.size !== world[key].length) report('Duplicate id', [key]);
      return ids;
    };
    const teamIds = uniqueIds('teams');
    const driverIds = uniqueIds('drivers');
    uniqueIds('circuits');

    const entered = new Set<string>();
    world.entries.forEach(({ driverId, teamId }, index) => {
      if (!driverIds.has(driverId)) report('Unknown driver', ['entries', index, 'driverId']);
      if (!teamIds.has(teamId)) report('Unknown team', ['entries', index, 'teamId']);
      if (entered.has(driverId)) report('Driver entered twice', ['entries', index, 'driverId']);
      entered.add(driverId);
    });
  })
  .readonly();

export type Balance = z.infer<typeof balanceSchema>;
export type PointsSystem = z.infer<typeof pointsSchema>;
export type World = z.infer<typeof worldSchema>;
