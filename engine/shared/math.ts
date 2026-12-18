/**
 * Small numeric helpers shared across the engine. All of them are pure.
 *
 * They use only arithmetic that every JavaScript engine computes to the same bit: `+ - * /`,
 * `Math.sqrt`, rounding and comparisons. ECMAScript lets `Math.exp`, `Math.log`, `Math.pow`, `**`
 * and the trigonometric functions differ by a little between engines, and a tiny difference
 * before a `Math.round` or a comparison with a draw can change a whole career, so the engine must
 * not use them (ESLint enforces this) and uses the versions here instead.
 */

/** Where the runs of `true` sit in one stretch of flags, so stretches can be joined later. */
export interface RunSummary {
  /** Run from the first flag; 0 if the first is false. */
  readonly atStart: number;
  /** Run up to and including the last flag; 0 if the last is false. */
  readonly atEnd: number;
  /** `longestRun` of the stretch. */
  readonly longest: number;
  /** Every flag is true, so the whole stretch is one run. True for an empty stretch. */
  readonly allTrue: boolean;
}

export function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Total of `value(item)` over the items. */
export function sumBy<T>(items: readonly T[], value: (item: T) => number): number {
  return items.reduce((total, item) => total + value(item), 0);
}

/** NaN for no values. */
export function average(values: readonly number[]): number {
  return sum(values) / values.length;
}

/** Population standard deviation: how far, typically, the values sit from their average. */
export function standardDeviation(values: readonly number[]): number {
  const mean = average(values);
  return Math.sqrt(average(values.map((value) => square(value - mean))));
}

/**
 * Where `value` ranks among `values`, highest first: 1 plus how many are strictly higher. Equal
 * values share a rank, as in "joint second".
 */
export function rankAmong(value: number, values: Iterable<number>): number {
  let higher = 0;
  for (const other of values) if (other > value) higher++;
  return higher + 1;
}

/** `value` kept within `min` and `max`, both included. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * `value` moved `share` of the way towards `target`: 0 keeps it, 1 reaches it. The further from
 * the target, the bigger the step, which is how worse cars and drivers catch up.
 */
export function closeGap(value: number, target: number, share: number): number {
  return value + share * (target - value);
}

/**
 * A parabola that is 0 at `start` and `valueAtReference` at `reference`, growing with the square
 * of the distance from `start`, on either side of it. The shape of the ageing curve and of the
 * chance of retiring.
 */
export function squaredRamp(
  x: number,
  start: number,
  reference: number,
  valueAtReference: number,
): number {
  return valueAtReference * square((x - start) / (reference - start));
}

export function square(value: number): number {
  return value * value;
}

/* ln 2 split in two (Cody and Waite), so k * LN2_HIGH is exact for the k used here. */
const LN2_HIGH = 0.6931471803691238;
const LN2_LOW = 1.9082149292705877e-10;
/* Below this, e^x is subnormal or 0; above it, e^x overflows. */
const MIN_EXP_ARGUMENT = -708;
const MAX_EXP_ARGUMENT = 709;
/* Taylor terms for e^r with |r| <= ln 2 / 2: the first one left out is below 1e-17 of the result. */
const EXP_TERMS = 14;

/**
 * e to the power `x`, within about 1e-15 of `Math.exp`, but the same to the bit in every engine.
 * 0 for `x` below -708, and Infinity above 709.
 */
export function portableExp(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x < MIN_EXP_ARGUMENT) return 0;
  if (x > MAX_EXP_ARGUMENT) return Infinity;
  /* x = k ln 2 + r, so e^x = 2^k e^r with r small enough for a short series. */
  const k = Math.round(x / Math.LN2);
  const r = x - k * LN2_HIGH - k * LN2_LOW;
  let series = 1;
  for (let n = EXP_TERMS; n >= 1; n--) series = 1 + (series * r) / n;
  return series * powerOfTwo(k);
}

/** 2 to the power `y`, the same to the bit in every engine. See `portableExp`. */
export function portablePow2(y: number): number {
  if (!Number.isFinite(y)) return portableExp(y);
  /* Past these, 2^y is 0 or Infinity as a double. */
  if (y < -1075) return 0;
  if (y > 1024) return Infinity;
  /* The whole part is an exact power of two; only the fraction, within 1/2 of 0, needs e^x. */
  const whole = Math.round(y);
  return portableExp((y - whole) * Math.LN2) * powerOfTwo(whole);
}

/**
 * `base` to the whole power `exponent`, by multiplying by `base` once for each step above 0 and
 * dividing by it once for each step below. Unlike `Math.pow`, which engines may round differently,
 * it is the same to the bit in every engine. Throws when `exponent` is not a whole number.
 */
export function integerPower(base: number, exponent: number): number {
  if (!Number.isInteger(exponent)) throw new RangeError(`Not a whole exponent: ${exponent}`);
  let result = 1;
  for (let step = Math.abs(exponent); step > 0; step--) {
    result = exponent > 0 ? result * base : result / base;
  }
  return result;
}

/**
 * The `degree`-th root of `value`: the number that gives `value` when raised to the whole power
 * `degree`. Like `integerPower`, it uses only arithmetic, so it is the same to the bit in every
 * engine, where `Math.pow(value, 1 / degree)` may not be. Newton's method, started above the
 * root, steps down towards it and stops once a step no longer makes it smaller. Throws when
 * `value` is negative or `degree` is not a whole number from 1.
 */
export function wholeRoot(value: number, degree: number): number {
  if (!(value >= 0)) throw new RangeError(`No real root of ${value}`);
  if (!Number.isInteger(degree) || degree < 1) throw new RangeError(`Not a root degree: ${degree}`);
  if (degree === 1 || value === 0) return value;
  /* (1 + (value - 1) / degree) ** degree is at least value (Bernoulli), so this is above the root. */
  let root = 1 + (value - 1) / degree;
  for (;;) {
    const next = ((degree - 1) * root + value / integerPower(root, degree - 1)) / degree;
    if (!(next < root)) return root;
    root = next;
  }
}

/* 2^k for a whole k in the range `portableExp` uses. Exact: it only doubles or halves. */
function powerOfTwo(k: number): number {
  return integerPower(2, k);
}

/** Length of the longest run of `true` in a row. */
export function longestRun(flags: readonly boolean[]): number {
  let longest = 0;
  let current = 0;
  for (const flag of flags) {
    current = flag ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return longest;
}

export function summariseRuns(flags: readonly boolean[]): RunSummary {
  const firstFalse = flags.indexOf(false);
  const lastFalse = flags.lastIndexOf(false);
  return {
    atStart: firstFalse < 0 ? flags.length : firstFalse,
    atEnd: lastFalse < 0 ? flags.length : flags.length - 1 - lastFalse,
    longest: longestRun(flags),
    allTrue: firstFalse < 0,
  };
}

/**
 * `longestRun` of the stretches joined end to end, worked out from their summaries alone: a run
 * that reaches the end of one stretch carries on into the next.
 */
export function longestRunAcross(summaries: readonly RunSummary[]): number {
  let longest = 0;
  let current = 0;
  for (const summary of summaries) {
    if (summary.allTrue) {
      current += summary.longest;
    } else {
      longest = Math.max(longest, current + summary.atStart);
      current = summary.atEnd;
    }
    longest = Math.max(longest, summary.longest, current);
  }
  return longest;
}

/**
 * Orders ids by code unit, the tie-breaker wherever a ranking could otherwise depend on input
 * order. Unlike `localeCompare`, the result is the same in every environment.
 */
export function compareIds(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/* Each list's index by id, built on first lookup. Lists are never changed in place. */
const indexes = new WeakMap<readonly { readonly id: string }[], ReadonlyMap<string, unknown>>();

/**
 * The item with this id, or undefined. The first lookup in a list indexes it, so later ones
 * cost nothing: the engine's lists are replaced, never changed in place, so the index cannot go
 * stale. Where two items share an id, the first counts, as with `find`.
 */
export function byId<Item extends { readonly id: string }>(
  items: readonly Item[],
  id: string,
): Item | undefined {
  let index = indexes.get(items);
  if (!index) {
    const built = new Map<string, Item>();
    for (const item of items) if (!built.has(item.id)) built.set(item.id, item);
    indexes.set(items, built);
    index = built;
  }
  return index.get(id) as Item | undefined;
}
