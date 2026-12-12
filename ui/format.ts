/** How numbers are written on screen, so every screen writes them the same way. */

/** Shown where there is no value yet, such as an average with nothing to average. */
export const NO_VALUE = '-';

/** A share from 0 to 1 as a percentage: `percent(0.885)` is "89%", `percent(0.885, 1)` "88.5%". */
export function percent(share: number, decimals = 0): string {
  return `${(share * 100).toFixed(decimals)}%`;
}

/** A driver rating as a whole number: driver paces keep decimals that screens do not show. */
export function rating(value: number): string {
  return String(Math.round(value));
}

/** A car rating with one decimal, so small differences between cars stay visible: "91.1". */
export function carRating(value: number): string {
  return value.toFixed(1);
}

/** One decimal, or NO_VALUE for null: "5.3". */
export function decimal(value: number | null): string {
  return value === null ? NO_VALUE : value.toFixed(1);
}

/** One decimal with its sign, for offsets: "+1.3", "-0.5", "+0.0". */
export function signed(value: number): string {
  return (value >= 0 ? '+' : '') + value.toFixed(1);
}

/** A whole number of places with its sign: "+3", "-2", "0", or NO_VALUE for null. */
export function placesChange(value: number | null): string {
  if (value === null) return NO_VALUE;
  return value > 0 ? `+${value}` : String(value);
}

/**
 * A finishing or standings position: "P3", or NO_VALUE for null. A position that can still change,
 * in a season being raced, reads "P3 (running)".
 */
export function position(value: number | null, final = true): string {
  if (value === null) return NO_VALUE;
  return final ? `P${value}` : `P${value} (running)`;
}
