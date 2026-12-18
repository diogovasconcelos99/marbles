/** What a race weekend is run on and what it records: circuits, entries, results and points. */
import { z } from 'zod';
import { idSchema, nameSchema } from '../shared';

const id = idSchema;
const name = nameSchema;

/**
 * A dry tyre, from the fastest, which wears soonest, to the slowest, which lasts longest. Each
 * one's pace and wear are balance data.
 */
export const tyreCompoundSchema = z.enum(['soft', 'medium', 'hard']);

export const circuitSchema = z
  .strictObject({
    id,
    /** The circuit's official name, such as Autodromo Nazionale Monza. */
    name,
    /** Where the circuit is, in English. Not always the country a race is named after. */
    country: name,
    /** How many laps a race here lasts. */
    laps: z.number().int().min(1),
    /**
     * The time a pit stop costs against staying out, in seconds: the pit lane at its speed limit
     * and the stop itself. The seed data uses each circuit's typical time in the pit lane at its 2026
     * race, from formula1.com's pit stop summaries: the median stop, after leaving out the stops more
     * than 10% slower than the median.
     */
    pitLossInSeconds: z.number().positive(),
    /**
     * How hard the circuit is on tyres, from 1 (gentle) to 5 (severe). The tyre model turns it into
     * how fast tyres wear. The seed data takes it from the hardest compound Pirelli brought in 2026:
     * C1 is 5, C2 is 3 and C3 is 1.
     */
    tyreStress: z.number().int().min(1).max(5),
  })
  .readonly();

/** One car on the grid. */
export const entrySchema = z.strictObject({ driverId: id, teamId: id }).readonly();

export const raceResultSchema = z
  .strictObject({
    circuitId: id,
    /** Every entry in starting order, from qualifying: index 0 started on pole. */
    grid: z.array(entrySchema).readonly(),
    /** Finishers in finishing order: index 0 is the winner. */
    classified: z.array(entrySchema).readonly(),
    /** Cars that did not finish. They have no position. */
    retired: z.array(entrySchema).readonly(),
    /**
     * Cars whose qualifying ended in a mechanical failure, so they set no time: the back of the
     * grid, in grid order. Missing in results recorded before it was kept.
     */
    qualifyingFailures: z.array(entrySchema).readonly().optional(),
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

export type TyreCompound = z.infer<typeof tyreCompoundSchema>;
export type Circuit = z.infer<typeof circuitSchema>;
export type Entry = z.infer<typeof entrySchema>;
export type RaceResult = z.infer<typeof raceResultSchema>;
export type PointsSystem = z.infer<typeof pointsSchema>;

/* The cars without a qualifying time start last, so they must be the grid's tail, in its order. */
export function failuresAreBackOfGrid({
  grid,
  qualifyingFailures = [],
}: {
  readonly grid: readonly { readonly driverId: string }[];
  readonly qualifyingFailures?: readonly { readonly driverId: string }[] | undefined;
}): boolean {
  const backOfGrid = grid.slice(grid.length - qualifyingFailures.length);
  return (
    qualifyingFailures.length <= grid.length &&
    qualifyingFailures.every((car, index) => car.driverId === backOfGrid[index]?.driverId)
  );
}
