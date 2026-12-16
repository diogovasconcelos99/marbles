/**
 * Domain model of a season. Schemas are the source of truth and the types derive from them, so
 * seed data and saved games are validated against exactly what the engine compiles against.
 *
 * Entities reference each other by id. Driver-to-team assignments belong to the season, not to
 * the driver, so a driver can change teams between seasons without changing identity.
 */
import { z } from 'zod';
import { clamp } from './math';

/*
 * Ids key plain objects such as ratings and form, so an id may not be a name every object already
 * has, like `constructor`: a lookup of a missing id would find the inherited value instead.
 */
const id = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Expected a kebab-case id')
  .refine(
    (candidateId) => !(candidateId in Object.prototype),
    'Expected an id that is not reserved',
  );
/** Longest name or nationality a save may hold. The longest in the seed data is 30 characters. */
export const MAX_NAME_LENGTH = 64;
/** A name or nationality: never blank, and short enough to fit a table cell. */
export const nameSchema = z.string().trim().min(1).max(MAX_NAME_LENGTH);
const name = nameSchema;
/**
 * Car ratings and driver paces are any number in this range, decimals included: development and
 * ageing move them by fractions of a point every winter, and screens show one decimal. The top is also
 * the ceiling cars develop towards, so nothing is ever perfect.
 */
export const MIN_RATING = 0;
export const MAX_RATING = 99;

const rating = z.number().min(MIN_RATING).max(MAX_RATING);

/** `value` kept within the rating range, for a car rating or driver pace that a change pushed out of it. */
export function clampRating(value: number): number {
  return clamp(value, MIN_RATING, MAX_RATING);
}
/**
 * The `report(message, path)` shorthand the schemas' cross-checks use to add a custom issue to a
 * refinement's context.
 */
export function issueReporter(ctx: {
  addIssue(issue: { code: 'custom'; message: string; path: PropertyKey[] }): void;
}) {
  return (message: string, path: PropertyKey[]) => ctx.addIssue({ code: 'custom', message, path });
}

/** Probability that one car finishes a race. */
const reliability = z.number().min(0).max(1);

/**
 * Why a driver retired: `age` for the roll after each season, whose chance grows with age,
 * `seatless` for going too many winters in a row without a seat, and `voluntary` for the player
 * choosing to retire at the end of a season.
 */
export const RETIREMENT_REASONS = ['age', 'seatless', 'voluntary'] as const;
export type RetirementReason = (typeof RETIREMENT_REASONS)[number];

export const driverSchema = z
  .strictObject({
    id,
    name,
    /** The country the driver races for, by its English name, such as United Kingdom. */
    nationality: name,
    /** Ages are counted in whole years: a driver's age in a season is its year minus this. */
    birthYear: z.number().int(),
    /**
     * The driver's first season in the category. A driver is a rookie in this season only.
     * Missing for a prospect, who has never raced.
     */
    debutYear: z.number().int().optional(),
    /**
     * For a driver the game generated: the first season they could have been signed for, as they
     * joined the free-agent pool in the winter before it. Kept after their debut, which can come
     * seasons later. Missing for drivers from the seed data.
     */
    prospectSince: z.number().int().optional(),
    /**
     * The last season before the driver retired, raced or not: a driver who sat seasons out
     * without a seat before retiring keeps the last of those. Missing while they are still active.
     * Retired drivers stay in the world so history keeps their names, but never race, age or
     * get a seat again.
     */
    retiredAfter: z.number().int().optional(),
    /** Why the driver retired, set with `retiredAfter`. */
    retirementReason: z.enum(RETIREMENT_REASONS).optional(),
    /** What the driver brings over a race distance. */
    racePace: rating,
    /**
     * One-lap pace, on the same scale as `racePace`: a driver can be quicker or slower over a
     * single qualifying lap than over a race. Ages by the same rule as `racePace`.
     */
    qualifyingPace: rating,
  })
  .refine(
    (driver) => driver.debutYear !== undefined || driver.prospectSince !== undefined,
    'A driver has a debut year or, as a prospect, a prospectSince year',
  )
  .refine(
    (driver) =>
      driver.debutYear === undefined ||
      driver.prospectSince === undefined ||
      driver.prospectSince <= driver.debutYear,
    'A driver cannot debut before they joined the pool',
  )
  .refine(
    (driver) => (driver.retiredAfter === undefined) === (driver.retirementReason === undefined),
    'A retired driver has a retirement reason, and an active one has none',
  )
  .refine(
    (driver) =>
      driver.retiredAfter === undefined ||
      (driver.debutYear !== undefined && driver.retiredAfter >= driver.debutYear),
    'A driver cannot retire before their debut',
  )
  .readonly();

export const teamSchema = z
  .strictObject({
    id,
    name,
    carRating: rating,
    /** Probability that one of the team's cars finishes a race. */
    reliability,
  })
  .readonly();

export const circuitSchema = z
  .strictObject({
    id,
    /** The circuit's official name, such as Autodromo Nazionale Monza. */
    name,
    /** Where the circuit is, in English. Not always the country a race is named after. */
    country: name,
  })
  .readonly();

/** One car on the grid. */
export const entrySchema = z.strictObject({ driverId: id, teamId: id }).readonly();

/**
 * One car on the grid of the world, with the driver's contract: the seat is theirs up to and
 * including the season `contractUntil`. Seasons record only the entry.
 */
export const seatSchema = z
  .strictObject({ driverId: id, teamId: id, contractUntil: z.number().int() })
  .readonly();

/* The cars without a qualifying time start last, so they must be the grid's tail, in its order. */
function failuresAreBackOfGrid({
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

/** Seeded offsets, in rating points, applied for a whole season. Keyed by id. */
const formSchema = z.record(id, z.number()).readonly();

export const seasonSchema = z
  .strictObject({
    year: z.number().int(),
    /** Circuit ids in race order. A circuit may appear more than once. */
    calendar: z.array(id).min(1).readonly(),
    entries: z.array(entrySchema).min(1).readonly(),
    form: z.strictObject({ drivers: formSchema, teams: formSchema }).readonly(),
    /**
     * The ratings the season is raced with, recorded when it starts. The world's ratings change
     * between seasons, so past seasons keep their own here. Keyed by id.
     */
    ratings: z
      .strictObject({
        cars: z
          .record(id, z.strictObject({ carRating: rating, reliability }).readonly())
          .readonly(),
        /** Each driver's race pace. */
        race: z.record(id, rating).readonly(),
        /** Each driver's qualifying pace. */
        qualifying: z.record(id, rating).readonly(),
        /**
         * The paces of the active drivers without a seat that season, prospects included: free
         * agents race nothing, so this is only a record of their level. Missing in seasons
         * started before it was recorded.
         */
        freeAgents: z
          .record(id, z.strictObject({ race: rating, qualifying: rating }).readonly())
          .readonly()
          .optional(),
      })
      .readonly(),
    /** Completed races: results[i] was run at calendar[i]. */
    results: z.array(raceResultSchema).readonly(),
  })
  .superRefine((season, ctx) => {
    const report = issueReporter(ctx);

    const teamByDriver = new Map(season.entries.map((e) => [e.driverId, e.teamId]));
    if (teamByDriver.size !== season.entries.length) {
      report('A driver is entered more than once', ['entries']);
    }
    const { cars, race, qualifying } = season.ratings;
    season.entries.forEach(({ driverId, teamId }, index) => {
      const hasRatings =
        Object.hasOwn(cars, teamId) &&
        Object.hasOwn(race, driverId) &&
        Object.hasOwn(qualifying, driverId);
      if (!hasRatings) {
        report('Every entry needs ratings', ['entries', index]);
      }
    });

    season.results.forEach((result, round) => {
      if (result.circuitId !== season.calendar[round]) {
        report('Result does not match the calendar', ['results', round, 'circuitId']);
      }

      const listsEveryEntrantOnce = (cars: readonly { driverId: string; teamId: string }[]) =>
        cars.length === season.entries.length &&
        new Set(cars.map((car) => car.driverId)).size === cars.length &&
        cars.every((car) => teamByDriver.get(car.driverId) === car.teamId);
      if (!listsEveryEntrantOnce([...result.classified, ...result.retired])) {
        report('Result must list every entry exactly once', ['results', round]);
      }
      if (!listsEveryEntrantOnce(result.grid)) {
        report('Grid must list every entry exactly once', ['results', round, 'grid']);
      }
      if (!failuresAreBackOfGrid(result)) {
        report('Qualifying failures must be the back of the grid, in grid order', [
          'results',
          round,
          'qualifyingFailures',
        ]);
      }
    });
  })
  .readonly();

export type Driver = z.infer<typeof driverSchema>;

/**
 * A driver's overall level: the average of race and qualifying pace. Used where one number has to
 * stand for the whole driver, such as deciding when they retire.
 */
export function overallPace({
  racePace,
  qualifyingPace,
}: Pick<Driver, 'racePace' | 'qualifyingPace'>): number {
  return (racePace + qualifyingPace) / 2;
}

/** False once the driver has retired. */
export function isActive(driver: Pick<Driver, 'retiredAfter'>): boolean {
  return driver.retiredAfter === undefined;
}

/** True for a driver who has never raced. */
export function isProspect(driver: Pick<Driver, 'debutYear'>): boolean {
  return driver.debutYear === undefined;
}

/** True in the driver's first season in the category. */
export function isRookieIn(driver: Pick<Driver, 'debutYear'>, year: number): boolean {
  return driver.debutYear === year;
}
export type Team = z.infer<typeof teamSchema>;
export type Circuit = z.infer<typeof circuitSchema>;
export type Entry = z.infer<typeof entrySchema>;
export type Seat = z.infer<typeof seatSchema>;
export type RaceResult = z.infer<typeof raceResultSchema>;
export type Season = z.infer<typeof seasonSchema>;
