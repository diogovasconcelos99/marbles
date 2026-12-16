/**
 * A career and how its seasons are read: the save shape of one career and the lookups every part
 * of the engine and the UI use on it. It depends only on the world and the seasons, so the
 * modules that read a career need not depend on the game state that plays it.
 */
import { z } from 'zod';
import { isSeasonComplete, seasonSchema, type Season } from '../season';
import { issueReporter } from '../shared';
import { worldSchema } from '../world';

export const careerSchema = z
  .strictObject({
    /**
     * The driver the player plays as. They follow the same market and retirement rules as every
     * other driver, so they may sit a season out as a free agent or retire, and the career goes on.
     */
    playerDriverId: z.string(),
    /**
     * Copy of the data taken when the career started, so later changes to ratings or tuning do not
     * alter it. A breaking change to the world schema is therefore a breaking change to saves.
     */
    world: worldSchema,
    /** The season being played. */
    season: seasonSchema,
    /** Completed seasons before the current one, oldest first. */
    history: z.array(seasonSchema).readonly(),
  })
  .superRefine(({ playerDriverId, world, season, history }, ctx) => {
    const report = issueReporter(ctx);

    const ids = (items: readonly { readonly id: string }[]) => new Set(items.map(({ id }) => id));
    const drivers = ids(world.drivers);
    const teams = ids(world.teams);
    const circuits = ids(world.circuits);

    if (!drivers.has(playerDriverId)) {
      report('The player is not a driver of the world', ['playerDriverId']);
    }
    if (!season.entries.every((e) => drivers.has(e.driverId) && teams.has(e.teamId))) {
      report('The season enters a driver or team missing from its world', ['season', 'entries']);
    }
    if (world.entries.some((seat) => seat.contractUntil < season.year)) {
      report('A seat of the world has a contract that ended before the season', [
        'world',
        'entries',
      ]);
    }
    if (!season.calendar.every((circuitId) => circuits.has(circuitId))) {
      report('The calendar has a circuit missing from its world', ['season', 'calendar']);
    }
    history.forEach((past, index) => {
      if (!isSeasonComplete(past)) {
        report('A past season is not complete', ['history', index]);
      }
      if (past.year !== season.year - (history.length - index)) {
        report('Past seasons must be consecutive years before the current one', [
          'history',
          index,
          'year',
        ]);
      }
    });
  })
  .readonly();

export type Career = z.infer<typeof careerSchema>;

/** Every season of the career, oldest first: the completed ones, then the current one. */
export function careerSeasons(career: Career): readonly Season[] {
  return [...career.history, career.season];
}

/** The year of the career's first season. */
export function careerStartYear(career: Career): number {
  return career.history[0]?.year ?? career.season.year;
}

/** The career's season raced in `year`, past or current. Undefined for any other year. */
export function careerSeason(career: Career, year: number): Season | undefined {
  return careerSeasons(career).find((season) => season.year === year);
}
