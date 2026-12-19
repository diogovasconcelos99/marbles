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

/** A stop in a strategy: the car comes in at the end of `lap` and leaves on `compound`. */
export const plannedStopSchema = z
  .strictObject({
    /** The car's in-lap: the stop's pit loss goes on this lap, and the new set starts the next. */
    lap: z.number().int().min(1),
    compound: tyreCompoundSchema,
  })
  .readonly();

/**
 * A car's plan for a race: its starting compound and its stops, in lap order. Whether it fits a
 * circuit and the pit rules is checked by `strategyProblems`, which needs the circuit's laps.
 */
export const strategySchema = z
  .strictObject({
    startingCompound: tyreCompoundSchema,
    stops: z.array(plannedStopSchema).readonly(),
  })
  .readonly();

/**
 * One car in a race state. Its randomness comes from the race seed and its grid slot alone, so no
 * other car's strategy or retirement can change it.
 */
export const carStateSchema = z
  .strictObject({
    entry: entrySchema,
    /** Where the car started: 0 is pole. It picks the car's draws from the race seed. */
    gridSlot: z.number().int().min(0),
    /**
     * The car's race pace on the day, in pace points: car and driver with the driver's form, plus
     * the race's noise. Fixed when the race starts.
     */
    racePace: z.number(),
    /** The chance of a mechanical failure on each lap, which over the race leaves its reliability. */
    failureChancePerLap: z.number().min(0).max(1),
    /**
     * How long the car has taken over the laps completed, in seconds, from the start, where each
     * grid slot sits a little behind the one ahead. Gaps are differences between these.
     */
    raceTimeInSeconds: z.number().min(0),
    /** The compound the car starts on: none until it chooses one, before the first lap. */
    startingCompound: tyreCompoundSchema.nullable(),
    /** The laps done on the set the car is on: 0 when it is fresh. */
    tyreAge: z.number().int().min(0),
    /** The stops already made, in lap order. With the starting compound they make the stints. */
    stopsMade: z.array(plannedStopSchema).readonly(),
    /** The stops still planned, in lap order. */
    plannedStops: z.array(plannedStopSchema).readonly(),
    /** The lap on which the car broke down, or null while it is running or once it has finished. */
    retiredOnLap: z.number().int().min(1).nullable(),
  })
  .readonly();

/** A race in progress. It moves on only through race actions and laps. */
export const raceStateSchema = z
  .strictObject({
    /** The circuit raced on: its laps, pit loss and tyre stress. */
    circuit: circuitSchema,
    /** The race seed: all of the race's randomness comes from it. */
    seed: z.number().int().min(0),
    /** The laps run so far: 0 before the start, the circuit's laps at the flag. */
    lapsCompleted: z.number().int().min(0),
    /**
     * Every car: the running ones in running order, which is the order of their race times, then
     * the retired ones, the latest to retire first.
     */
    cars: z.array(carStateSchema).readonly(),
  })
  .readonly();

/**
 * A choice that changes a race state. A strategy is applied as a `chooseStartingTyre` and one
 * `pit` for each planned stop.
 */
export const raceActionSchema = z.discriminatedUnion('type', [
  z
    .strictObject({
      type: z.literal('chooseStartingTyre'),
      driverId: id,
      compound: tyreCompoundSchema,
    })
    .readonly(),
  z
    .strictObject({
      type: z.literal('pit'),
      driverId: id,
      lap: z.number().int().min(1),
      compound: tyreCompoundSchema,
    })
    .readonly(),
]);

/**
 * A car's strategy as it was raced, written short to keep saves small: the starting compound's
 * letter, then each stop made as its in-lap and the new compound's letter, such as "M27H" for
 * medium, then hard from lap 28. `strategyCode` writes one and `strategyOfCode` reads it.
 */
export const strategyCodeSchema = z.string().regex(/^[SMH](?:[1-9]\d*[SMH])*$/);

/**
 * How each car's race went, beyond its position, in the order of the result's own lists: the
 * classified cars, then the retired ones.
 */
export const raceDetailsSchema = z
  .strictObject({
    /**
     * Each car's strategy as raced, as a strategy code: the classified cars, then the retired ones,
     * whose stops end where they broke down.
     */
    strategyCodes: z.array(strategyCodeSchema).readonly(),
    /** The lap each retired car broke down on, in `retired` order: it completed the ones before. */
    retiredOnLaps: z.array(z.number().int().min(1)).readonly(),
    /**
     * How far each classified car finished behind the winner, in `classified` order, in seconds to
     * the thousandth: 0 for the winner.
     */
    gapsToLeaderInSeconds: z.array(z.number().min(0)).readonly(),
  })
  .readonly();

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
    /**
     * Each car's strategy as raced, and its gap to the winner or the lap it broke down on. Missing
     * in results recorded before they were kept.
     */
    details: raceDetailsSchema.optional(),
  })
  .refine(
    ({ classified, retired, details }) =>
      details === undefined ||
      (details.strategyCodes.length === classified.length + retired.length &&
        details.retiredOnLaps.length === retired.length &&
        details.gapsToLeaderInSeconds.length === classified.length),
    'The details must list every car of the result, in its order',
  )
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
export type PlannedStop = z.infer<typeof plannedStopSchema>;
export type Strategy = z.infer<typeof strategySchema>;
export type CarState = z.infer<typeof carStateSchema>;
export type RaceState = z.infer<typeof raceStateSchema>;
export type RaceAction = z.infer<typeof raceActionSchema>;
export type RaceDetails = z.infer<typeof raceDetailsSchema>;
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
