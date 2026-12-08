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

/** Uniform float in [0, 1). */
export function nextFloat(rng: Rng): Draw {
  const state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
  return { value, rng: { state } };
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
 * seed plays out identically everywhere; `Math.log` and `Math.cos` may differ between engines.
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
