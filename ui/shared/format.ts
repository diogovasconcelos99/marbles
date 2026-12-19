/**
 * How numbers and short lines of text are written on screen, so every screen writes them the same
 * way.
 */
import type { RetirementReason } from '../../engine';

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

/** One decimal, or NO_VALUE for null: "5.3". */
export function decimal(value: number | null): string {
  return value === null ? NO_VALUE : value.toFixed(1);
}

/** One decimal with its sign, for offsets: "+1.3", "-0.5", "+0.0". */
export function signed(value: number): string {
  return (value >= 0 ? '+' : '') + value.toFixed(1);
}

/**
 * Seconds behind a reference, with one decimal and its sign: "+1.3 s", "+0.0 s" for anything that
 * rounds to nothing, either way, "-0.4 s" for ahead, or NO_VALUE for null.
 */
export function secondsBehind(value: number | null): string {
  if (value === null) return NO_VALUE;
  const tenths = Math.round(value * 10);
  return `${tenths < 0 ? '-' : '+'}${(Math.abs(tenths) / 10).toFixed(1)} s`;
}

/**
 * A gap behind the winner, to the tenth: "+12.3 s" under a minute, "+1:02.3" from a minute on, the
 * way race timing writes them.
 */
export function gapToLeader(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  if (tenths < 600) return `+${(tenths / 10).toFixed(1)} s`;
  const minutes = Math.floor(tenths / 600);
  const secondsPart = ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
  return `+${minutes}:${secondsPart}`;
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
  voluntary: 'By choice',
};

/** Why a driver retired, as the end of "Retired after 2030": empty for age, the usual reason. */
export const RETIREMENT_DETAILS: Readonly<Record<RetirementReason, string>> = {
  age: '',
  seatless: ', after too many winters without a seat',
  voluntary: ', by choice',
};

/**
 * When a driver entered the game and first raced: "Prospect since 2027, debut in 2028." for a
 * driver who joined as a prospect, "Prospect since 2027." while they still wait, "Debut in 2019."
 * for a seed driver who had already raced.
 */
export function debutLine(prospectSince: number | null, debutYear: number | null): string {
  if (prospectSince !== null) {
    return debutYear === null
      ? `Prospect since ${prospectSince}.`
      : `Prospect since ${prospectSince}, debut in ${debutYear}.`;
  }
  return debutYear === null ? '' : `Debut in ${debutYear}.`;
}

/**
 * Where the player stands in a season: "Racing as Ana for Alpha." (or "Raced as" for a past season),
 * "Ana is without a seat this season, as a free agent." (or "was"), or "Ana retired after the 2030
 * season." for a season after they retired. In the season they retired after, the line for that
 * season ends with "Retires after this season." (or "Retired").
 */
export function playerStatusLine({
  driverName,
  teamName,
  retiredAfter,
  year,
  currentSeason,
}: {
  readonly driverName: string;
  /** The player's team that season. Null if they had no seat. */
  readonly teamName: string | null;
  /** The last season the player raced or sat out, if they have retired. */
  readonly retiredAfter: number | null;
  readonly year: number;
  readonly currentSeason: boolean;
}): string {
  if (retiredAfter !== null && retiredAfter < year) {
    return `${driverName} retired after the ${retiredAfter} season.`;
  }
  const status =
    teamName !== null
      ? `${currentSeason ? 'Racing' : 'Raced'} as ${driverName} for ${teamName}.`
      : `${driverName} ${currentSeason ? 'is' : 'was'} without a seat this season, as a free agent.`;
  if (retiredAfter !== year) return status;
  return `${status} ${currentSeason ? 'Retires' : 'Retired'} after this season.`;
}

/** Marks a driver in their first season. */
export const ROOKIE_MARK = 'R';

/** Marks a car that set no time in qualifying, after a mechanical failure. */
export const NO_QUALIFYING_TIME_MARK = 'NT';

export const NO_QUALIFYING_TIME_TITLE = 'No time in qualifying: mechanical failure';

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
