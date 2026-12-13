/** How numbers are written on screen, so every screen writes them the same way. */
import type { RetirementReason } from '../engine';

/** Shown where there is no value yet, such as an average with nothing to average. */
export const NO_VALUE = '-';

/** A share from 0 to 1 as a percentage: `percent(0.885)` is "89%", `percent(0.885, 1)` "88.5%". */
export function percent(share: number, decimals = 0): string {
  return `${(share * 100).toFixed(decimals)}%`;
}

/**
 * A car rating or driver pace with one decimal, so small differences and the fractions that
 * development and ageing add each winter stay visible: "91.1".
 */
export function rating(value: number): string {
  return value.toFixed(1);
}

/** A rank as an ordinal: "1st", "2nd", "3rd", "4th", "11th", "22nd". */
export function ordinal(rank: number): string {
  const lastTwoDigits = rank % 100;
  if (lastTwoDigits >= 11 && lastTwoDigits <= 13) return `${rank}th`;
  const suffixes: Record<number, string> = { 1: 'st', 2: 'nd', 3: 'rd' };
  return `${rank}${suffixes[rank % 10] ?? 'th'}`;
}

/** A car rating with where it ranked that season: "91.1 (2nd)". */
export function carPerformance(carRating: number, rank: number): string {
  return `${rating(carRating)} (${ordinal(rank)})`;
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

/** Why a driver retired, in a word or two for a table cell. */
export const RETIREMENT_REASON_LABELS: Readonly<Record<RetirementReason, string>> = {
  age: 'Age',
  seatless: 'No seat',
};

/**
 * When a driver entered the game and first raced: "Generated in 2027, debut in 2028." for a
 * generated driver, "Generated in 2027." while they still wait, "Debut in 2019." for a seed driver.
 */
export function debutLine(prospectSince: number | null, debutYear: number | null): string {
  if (prospectSince !== null) {
    return debutYear === null
      ? `Generated in ${prospectSince}.`
      : `Generated in ${prospectSince}, debut in ${debutYear}.`;
  }
  return debutYear === null ? '' : `Debut in ${debutYear}.`;
}

/** Marks a driver in their first season. */
export const ROOKIE_MARK = 'R';

/** "Champion" for one title, "3-time champion" for more. */
export function championTitle(titles: number): string {
  return titles === 1 ? 'Champion' : `${titles}-time champion`;
}

/** Marks a champion by how many titles they have: "WC", "2× WC". Empty for none. */
export function championMark(titles: number): string {
  if (titles <= 0) return '';
  return titles === 1 ? 'WC' : `${titles}× WC`;
}

/** A head-to-head score as "ahead - behind", such as "13 - 10". */
export function versus(ahead: number, behind: number): string {
  return `${ahead} - ${behind}`;
}
