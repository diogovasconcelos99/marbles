/**
 * Schema building blocks every context shares: ids, names, the rating scale and the helper the
 * schemas' cross-checks report issues with. Schemas are the source of truth and the types derive
 * from them, so seed data and saved games are validated against exactly what the engine compiles
 * against.
 */
import { z } from 'zod';
import { clamp } from './math';

/*
 * Ids key plain objects such as ratings and form, so an id may not be a name every object already
 * has, like `constructor`: a lookup of a missing id would find the inherited value instead.
 */
export const idSchema = z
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
/**
 * Car ratings and driver paces are any number in this range, decimals included: development and
 * ageing move them by fractions of a point every winter, and screens show one decimal. The top is also
 * the ceiling cars develop towards, so nothing is ever perfect.
 */
export const MIN_RATING = 0;
export const MAX_RATING = 99;

export const ratingSchema = z.number().min(MIN_RATING).max(MAX_RATING);

/** Probability that one car finishes a race. */
export const reliabilitySchema = z.number().min(0).max(1);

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
