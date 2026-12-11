/** The static data a season is built from, with the cross-reference checks between its parts. */
import { z } from 'zod';
import { circuitSchema, driverSchema, entrySchema, MAX_RATING, teamSchema } from './domain';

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
    /** Standard deviation of the season-long offset of each team and driver, in rating points. */
    seasonForm: z.number().min(0),
    /** How car ratings change between seasons. */
    development: z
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
      .readonly(),
    /**
     * How driver skill changes with age between seasons. The expected change follows two
     * parabolas: gains shrink from `growthAtReferenceAge` at `growthReferenceAge` to nothing at
     * `peakFromAge`, skill holds until `declineFromAge`, then losses grow to
     * `declineAtReferenceAge` at `declineReferenceAge` and keep growing after it.
     */
    ageing: z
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
