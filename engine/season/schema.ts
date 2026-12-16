/**
 * The season: its calendar, entries, the ratings and form it is raced with, and its results so
 * far. A season is the unit history is kept in.
 */
import { z } from 'zod';
import { entrySchema, failuresAreBackOfGrid, raceResultSchema } from '../racing';
import { idSchema, issueReporter, ratingSchema, reliabilitySchema } from '../shared';

const id = idSchema;
const rating = ratingSchema;
const reliability = reliabilitySchema;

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

export type Season = z.infer<typeof seasonSchema>;
