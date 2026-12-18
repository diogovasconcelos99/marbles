/**
 * Seeded PRNG (mulberry32) with explicit, immutable state.
 *
 * Each draw returns the value together with the next state, so the generator can live inside
 * `GameState` and survive a save/load round trip. Changing the algorithm changes every
 * simulated season, so treat it as a breaking change.
 */
export interface Rng {
  /** Unsigned 32-bit integer. */
  readonly state: number;
}

export interface Draw {
  readonly value: number;
  readonly rng: Rng;
}

const UINT32_RANGE = 0x1_0000_0000;

export function isUint32(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value < UINT32_RANGE;
}

export function createRng(seed: number): Rng {
  if (!isUint32(seed)) {
    throw new RangeError(`Seed must be an unsigned 32-bit integer, got ${seed}`);
  }
  return { state: seed };
}

/* What mulberry32 adds to its state on every draw. */
const STATE_STEP = 0x6d2b79f5;

/** Uniform float in [0, 1). */
export function nextFloat(rng: Rng): Draw {
  const state = (rng.state + STATE_STEP) >>> 0;
  return { value: floatOfState(state), rng: { state } };
}

/**
 * The float `nextFloat` returns on draw number `drawIndex` (0 for the first) of `createRng(seed)`,
 * worked out without the draws before it. Mulberry32's state only moves on by a fixed step, so
 * any draw can be reached directly: a race uses this to give each car its own draws on each lap,
 * which no other car's draws can shift.
 */
export function floatAtDraw(seed: number, drawIndex: number): number {
  if (!isUint32(seed)) throw new RangeError(`Seed must be an unsigned 32-bit integer, got ${seed}`);
  if (!Number.isSafeInteger(drawIndex) || drawIndex < 0) {
    throw new RangeError(`Draw index must be a whole number from 0, got ${drawIndex}`);
  }
  /* Math.imul keeps the low 32 bits of the product, which is all the state keeps. */
  return floatOfState((seed + Math.imul(drawIndex + 1, STATE_STEP)) >>> 0);
}

/**
 * Unsigned 32-bit integer: mulberry32's raw output for one draw, the same draw `nextFloat` would
 * give as a float (that float times 2^32). Seeds for other generators are drawn this way, such as
 * each race's seed from the career's random numbers.
 */
export function nextUint32(rng: Rng): Draw {
  const state = (rng.state + STATE_STEP) >>> 0;
  return { value: uint32OfState(state), rng: { state } };
}

/** Integer in [min, max). */
export function nextInt(rng: Rng, min: number, max: number): Draw {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max <= min) {
    throw new RangeError(`Invalid integer range [${min}, ${max})`);
  }
  const draw = nextFloat(rng);
  return { value: min + Math.floor(draw.value * (max - min)), rng: draw.rng };
}

/**
 * Approximately standard normal (Irwin-Hall: 12 uniforms minus 6). It uses only addition, so a
 * seed plays out identically everywhere; Box-Muller would need `Math.log` and `Math.cos`, which
 * may differ between engines (see `math.ts`).
 */
export function nextGaussian(rng: Rng): Draw {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const draw = nextFloat(rng);
    sum += draw.value;
    rng = draw.rng;
  }
  return { value: sum - 6, rng };
}

/**
 * Index of one of `weights`, each picked with a chance proportional to its weight. Weights must
 * be positive.
 */
export function nextWeightedIndex(rng: Rng, weights: readonly number[]): Draw {
  if (weights.length === 0 || weights.some((weight) => !(weight > 0))) {
    throw new RangeError('Expected at least one weight, all positive');
  }
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const draw = nextFloat(rng);
  let remaining = draw.value * total;
  for (const [index, weight] of weights.entries()) {
    remaining -= weight;
    if (remaining < 0) return { value: index, rng: draw.rng };
  }
  /* Rounding can leave a sliver past the last weight. */
  return { value: weights.length - 1, rng: draw.rng };
}

/* Mulberry32's output for a state, as an unsigned 32-bit integer. */
function uint32OfState(state: number): number {
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

/* Mulberry32's output for a state, as a float in [0, 1). */
function floatOfState(state: number): number {
  return uint32OfState(state) / UINT32_RANGE;
}
