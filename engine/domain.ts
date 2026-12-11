/**
 * Domain model of a season. Schemas are the source of truth and the types derive from them, so
 * seed data and saved games are validated against exactly what the engine compiles against.
 *
 * Entities reference each other by id. Driver-to-team assignments belong to the season, not to
 * the driver, so a driver can change teams between seasons without changing identity.
 */
import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Expected a kebab-case id');
const name = z.string().trim().min(1);
/**
 * Car ratings are whole numbers in this range, and driver skills any number in it. The top is
 * also the ceiling cars develop towards, so nothing is ever perfect.
 */
export const MIN_RATING = 0;
export const MAX_RATING = 99;

const rating = z.number().int().min(MIN_RATING).max(MAX_RATING);
/**
 * A driver's skill, on the same scale as a rating but with decimals: ageing moves it by fractions
 * of a point every winter. Screens round it.
 */
const skill = z.number().min(MIN_RATING).max(MAX_RATING);
/** Probability that one car finishes a race. */
const reliability = z.number().min(0).max(1);

export const driverSchema = z
  .strictObject({
    id,
    name,
    /** Ages are counted in whole years: a driver's age in a season is its year minus this. */
    birthYear: z.number().int(),
    /** What the driver brings over a race distance. */
    racePace: skill,
    /**
     * One-lap pace, on the same scale as `racePace`: a driver can be quicker or slower over a
     * single qualifying lap than over a race. Ages by the same rule as `racePace`.
     */
    qualifyingPace: skill,
  })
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

export const raceResultSchema = z
  .strictObject({
    circuitId: id,
    /** Every entry in starting order, from qualifying: index 0 started on pole. */
    grid: z.array(entrySchema).readonly(),
    /** Finishers in finishing order: index 0 is the winner. */
    classified: z.array(entrySchema).readonly(),
    /** Cars that did not finish. They have no position. */
    retired: z.array(entrySchema).readonly(),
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
        race: z.record(id, skill).readonly(),
        /** Each driver's qualifying pace. */
        qualifying: z.record(id, skill).readonly(),
      })
      .readonly(),
    /** Completed races: results[i] was run at calendar[i]. */
    results: z.array(raceResultSchema).readonly(),
  })
  .superRefine((season, ctx) => {
    const report = (message: string, path: PropertyKey[]) =>
      ctx.addIssue({ code: 'custom', message, path });

    const teamByDriver = new Map(season.entries.map((e) => [e.driverId, e.teamId]));
    if (teamByDriver.size !== season.entries.length) {
      report('A driver is entered more than once', ['entries']);
    }
    season.entries.forEach(({ driverId, teamId }, index) => {
      const { cars, race, qualifying } = season.ratings;
      if (!(teamId in cars) || !(driverId in race) || !(driverId in qualifying)) {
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
    });
  })
  .readonly();

export type Driver = z.infer<typeof driverSchema>;
export type Team = z.infer<typeof teamSchema>;
export type Circuit = z.infer<typeof circuitSchema>;
export type Entry = z.infer<typeof entrySchema>;
export type RaceResult = z.infer<typeof raceResultSchema>;
export type Season = z.infer<typeof seasonSchema>;
