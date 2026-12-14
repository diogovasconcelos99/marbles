/** Small numeric helpers shared across the engine. All of them are pure. */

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
  return Math.sqrt(average(values.map((value) => (value - mean) ** 2)));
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
  return valueAtReference * ((x - start) / (reference - start)) ** 2;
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

/**
 * Orders ids by code unit, the tie-breaker wherever a ranking could otherwise depend on input
 * order. Unlike `localeCompare`, the result is the same in every environment.
 */
export function compareIds(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
