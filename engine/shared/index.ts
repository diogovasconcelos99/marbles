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
  integerPower,
  longestRun,
  longestRunAcross,
  portableExp,
  portablePow2,
  rankAmong,
  square,
  squaredRamp,
  standardDeviation,
  sum,
  sumBy,
  summariseRuns,
  wholeRoot,
  type RunSummary,
} from './math';
export {
  createRng,
  floatAtDraw,
  isUint32,
  nextFloat,
  nextGaussian,
  nextInt,
  nextUint32,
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
