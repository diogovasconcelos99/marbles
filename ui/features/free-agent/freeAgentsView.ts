import { ageIn, freeAgentsOf, type Career } from '../../../engine';
import { namesOf } from '../../shared/names';
import { statsOf } from '../../shared/statsCache';

export interface FreeAgentRow {
  readonly driverId: string;
  readonly name: string;
  readonly nationality: string;
  /** The driver's age in the current season. */
  readonly age: number;
  /** Titles won so far, for the champion marker. */
  readonly titles: number;
  /** Debug: the driver's skills now, and the overall pace teams rate them at. */
  readonly racePace: number;
  readonly qualifyingPace: number;
  readonly ratedPace: number;
  /** The last season raced and its team. Null for a driver who has never raced in the career. */
  readonly lastSeason: number | null;
  readonly lastTeamId: string | null;
  readonly lastTeamName: string;
  /** For a prospect, the first season they could have been signed for. */
  readonly prospectSince: number | null;
  /** Winters in a row they may still go unsigned, the coming one included, before leaving. */
  readonly seatlessWintersLeft: number;
  /** The driver the player plays as. */
  readonly isPlayer: boolean;
}

export interface FreeAgentsView {
  /** The season the pool sits out. */
  readonly year: number;
  /** Best rated first. */
  readonly rows: readonly FreeAgentRow[];
}

export function freeAgentsView(career: Career): FreeAgentsView {
  const names = namesOf(career);
  const stats = statsOf(career);
  const year = career.season.year;

  return {
    year,
    rows: freeAgentsOf(career).map((agent) => {
      const { driver } = agent;
      return {
        driverId: driver.id,
        name: driver.name,
        nationality: driver.nationality,
        age: ageIn(driver, year),
        titles: stats.drivers.get(driver.id)?.titles ?? 0,
        racePace: driver.racePace,
        qualifyingPace: driver.qualifyingPace,
        ratedPace: agent.ratedPace,
        lastSeason: agent.lastSeason ?? null,
        lastTeamId: agent.lastTeamId ?? null,
        lastTeamName: agent.lastTeamId === undefined ? '' : names.team(agent.lastTeamId),
        prospectSince: driver.prospectSince ?? null,
        seatlessWintersLeft: agent.seatlessWintersLeft,
        isPlayer: driver.id === career.playerDriverId,
      };
    }),
  };
}
