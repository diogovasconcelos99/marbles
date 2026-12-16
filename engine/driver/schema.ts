/**
 * The driver: who they are, their paces and where they stand in their career. Driver-to-team
 * assignments belong to the season and the market, not to the driver, so a driver can change teams
 * between seasons without changing identity.
 */
import { z } from 'zod';
import { idSchema, nameSchema, ratingSchema } from '../shared';

const id = idSchema;
const name = nameSchema;
const rating = ratingSchema;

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

/** Where rookies' names come from: one nationality, how often it appears and its names. */
export const nationalitySchema = z
  .strictObject({
    /** A country by its English name, as in a driver's `nationality`. */
    nationality: nameSchema,
    /** Relative to the other nationalities, such as how many drivers each has had. */
    weight: z.number().positive(),
    firstNames: z.array(nameSchema).min(1).readonly(),
    surnames: z.array(nameSchema).min(1).readonly(),
  })
  .readonly();

export type Driver = z.infer<typeof driverSchema>;
export type Nationality = z.infer<typeof nationalitySchema>;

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
