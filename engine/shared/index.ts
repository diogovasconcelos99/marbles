/**
 * Public API of the shared context. Import from here, never from its files.
 *
 * Kernel every context builds on: the seeded RNG, portable math and the schema building blocks
 * (ids, names, the rating scale).
 */
export {
  average,
  byId,
  clamp,
  closeGap,
  compareIds,
  longestRun,
  portableExp,
  portablePow2,
  rankAmong,
  square,
  squaredRamp,
  standardDeviation,
  sumBy,
} from './math';
export {
  createRng,
  isUint32,
  nextFloat,
  nextGaussian,
  nextInt,
  nextWeightedIndex,
  type Rng,
} from './rng';
export {
  MAX_NAME_LENGTH,
  MAX_RATING,
  MIN_RATING,
  clampRating,
  idSchema,
  issueReporter,
  nameSchema,
  ratingSchema,
  reliabilitySchema,
} from './schema';
