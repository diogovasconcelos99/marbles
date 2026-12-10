import type { Career } from '../engine';
import { position as formatPosition } from './format';
import { namesOf } from './names';

export interface CalendarRound {
  /** 1-based. */
  readonly round: number;
  readonly circuitName: string;
  readonly country: string;
  readonly status: 'done' | 'next' | 'upcoming';
  /** Null until the race is run. */
  readonly winnerId: string | null;
  readonly winnerName: string | null;
  /** The player's finish, such as "P4" or "DNF". Null until the race is run. */
  readonly playerFinish: string | null;
}

/** Every round of the season, run or not, ready to display. */
export function calendarView(career: Career): CalendarRound[] {
  const { playerDriverId, season } = career;
  const names = namesOf(career);
  const raced = season.results.length;

  return season.calendar.map((circuitId, index) => {
    const result = season.results[index];
    const position = result?.classified.findIndex((e) => e.driverId === playerDriverId) ?? -1;
    const winner = result?.classified[0];
    return {
      round: index + 1,
      circuitName: names.circuit(circuitId),
      country: names.circuitCountry(circuitId),
      status: index < raced ? 'done' : index === raced ? 'next' : 'upcoming',
      winnerId: winner?.driverId ?? null,
      winnerName: winner ? names.driver(winner.driverId) : null,
      playerFinish: result ? (position >= 0 ? formatPosition(position + 1) : 'DNF') : null,
    };
  });
}
