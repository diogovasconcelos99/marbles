import type { Career, Season } from '../../../engine';
import { position as formatPosition } from '../../shared/format';
import { namesOf } from '../../shared/names';

export interface CalendarRound {
  /** 1-based. */
  readonly round: number;
  readonly circuitName: string;
  readonly country: string;
  readonly status: 'done' | 'next' | 'upcoming';
  /** Null until the race is run. */
  readonly winnerId: string | null;
  readonly winnerName: string | null;
  /** Who started first on the grid. Null until the race is run. */
  readonly poleId: string | null;
  readonly poleName: string | null;
  /**
   * The player's starting position, such as "P3". Null until the race is run, and for a race the
   * player was not entered in.
   */
  readonly playerGrid: string | null;
  /**
   * The player's finish, such as "P4" or "DNF". Null until the race is run, and for a race the
   * player was not entered in.
   */
  readonly playerFinish: string | null;
}

/** Every round of a season of the career, run or not, ready to display. The current one by default. */
export function calendarView(career: Career, season: Season = career.season): CalendarRound[] {
  const { playerDriverId, world } = career;
  const names = namesOf({ world, season });
  const raced = season.results.length;

  return season.calendar.map((circuitId, index) => {
    const result = season.results[index];
    const position = result?.classified.findIndex((e) => e.driverId === playerDriverId) ?? -1;
    const winner = result?.classified[0];
    const pole = result?.grid[0];
    const grid = result?.grid.findIndex((e) => e.driverId === playerDriverId) ?? -1;
    return {
      round: index + 1,
      circuitName: names.circuit(circuitId),
      country: names.circuitCountry(circuitId),
      status: index < raced ? 'done' : index === raced ? 'next' : 'upcoming',
      winnerId: winner?.driverId ?? null,
      winnerName: winner ? names.driver(winner.driverId) : null,
      poleId: pole?.driverId ?? null,
      poleName: pole ? names.driver(pole.driverId) : null,
      playerGrid: result && grid >= 0 ? formatPosition(grid + 1) : null,
      playerFinish:
        result && grid >= 0 ? (position >= 0 ? formatPosition(position + 1) : 'DNF') : null,
    };
  });
}
