/** Aggregates many simulated seasons into the numbers used to judge balance. */
import {
  constructorStandings,
  createRng,
  driverStandings,
  simulateSeason,
  type World,
} from '../engine';

/**
 * The Milestone 1 balance target for independent 2026 seasons: enough different champions, and no
 * driver winning too many titles. The cap is 45% rather than 40% because the 2026 ratings follow
 * the real season, in which Antonelli was this dominant.
 */
export const BALANCE_TARGET = { minChampions: 5, maxTitleShare: 0.45 } as const;

export interface DriverStats {
  readonly id: string;
  readonly titleShare: number;
  readonly avgPoints: number;
  readonly avgWins: number;
  readonly avgPoles: number;
  /** Over classified finishes only; null if the driver never finished. */
  readonly avgFinish: number | null;
  /**
   * Places gained from the grid per classified finish: positive means the driver usually finishes
   * ahead of where they start. Null if the driver never finished.
   */
  readonly avgPlacesGained: number | null;
  /** Average races per season ahead of and behind the teammate, when both finished. */
  readonly aheadOfTeammate: number;
  readonly behindTeammate: number;
}

export interface TeamStats {
  readonly id: string;
  readonly titleShare: number;
  readonly avgPoints: number;
  readonly avgWins: number;
  readonly avgPoles: number;
  /** Over the team's classified finishes only; null if no car ever finished. */
  readonly avgFinish: number | null;
  /** Places gained from the grid per classified finish of either car; null if none finished. */
  readonly avgPlacesGained: number | null;
  /** Cars that did not finish, per season, counting both cars. */
  readonly avgDnfs: number;
}

export interface Summary {
  /** Most titles first, then most points. */
  readonly drivers: readonly DriverStats[];
  /** Most constructors' titles first, then most points. */
  readonly teams: readonly TeamStats[];
  /** Share of races won from pole. */
  readonly poleWinShare: number;
  /** Share of races won from the front row. */
  readonly frontRowWinShare: number;
  /** How many places, either way, a finisher typically ends from where they started. */
  readonly averagePlacesMoved: number;
}

export function summarise(world: World, seasons: number, firstSeed: number): Summary {
  const totals = new Map(
    world.entries.map(({ driverId, teamId }) => [
      driverId,
      {
        teamId,
        titles: 0,
        points: 0,
        wins: 0,
        poles: 0,
        positions: 0,
        finishes: 0,
        placesGained: 0,
        ahead: 0,
        behind: 0,
      },
    ]),
  );
  const teamTotals = new Map(
    world.teams.map((team) => [
      team.id,
      {
        titles: 0,
        points: 0,
        wins: 0,
        poles: 0,
        positions: 0,
        finishes: 0,
        placesGained: 0,
        dnfs: 0,
      },
    ]),
  );
  let races = 0;
  let poleWins = 0;
  let frontRowWins = 0;
  let placesMoved = 0;
  let finishes = 0;

  for (let i = 0; i < seasons; i++) {
    const { season } = simulateSeason(world, 2026, createRng((firstSeed + i) >>> 0));

    for (const row of driverStandings(season, world.points)) {
      const total = totals.get(row.id);
      if (!total) continue;
      total.titles += row.position === 1 ? 1 : 0;
      total.points += row.points;
      total.wins += row.finishes[0] ?? 0;
    }

    for (const row of constructorStandings(season, world.points)) {
      const total = teamTotals.get(row.id);
      if (!total) continue;
      total.titles += row.position === 1 ? 1 : 0;
      total.points += row.points;
    }

    for (const { grid, classified, retired } of season.results) {
      races += 1;
      const winningTeam = teamTotals.get(classified[0]?.teamId ?? '');
      if (winningTeam) winningTeam.wins += 1;
      const poleTeam = teamTotals.get(grid[0]?.teamId ?? '');
      if (poleTeam) poleTeam.poles += 1;
      for (const { teamId } of retired) {
        const total = teamTotals.get(teamId);
        if (total) total.dnfs += 1;
      }
      const winnerStart = grid.findIndex((car) => car.driverId === classified[0]?.driverId);
      if (winnerStart === 0) poleWins += 1;
      if (winnerStart === 0 || winnerStart === 1) frontRowWins += 1;
      const poleSitter = totals.get(grid[0]?.driverId ?? '');
      if (poleSitter) poleSitter.poles += 1;
      classified.forEach(({ driverId }, index) => {
        const placesGained = grid.findIndex((car) => car.driverId === driverId) - index;
        placesMoved += Math.abs(placesGained);
        finishes += 1;
        const total = totals.get(driverId);
        if (total) total.placesGained += placesGained;
        const team = teamTotals.get(classified[index]?.teamId ?? '');
        if (team) {
          team.placesGained += placesGained;
          team.positions += index + 1;
          team.finishes += 1;
        }
      });

      classified.forEach(({ driverId, teamId }, index) => {
        const total = totals.get(driverId);
        if (!total) return;
        total.positions += index + 1;
        total.finishes += 1;

        classified.forEach((other, otherIndex) => {
          if (other.teamId !== teamId || other.driverId === driverId) return;
          if (index < otherIndex) total.ahead += 1;
          else total.behind += 1;
        });
      });
    }
  }

  const drivers = [...totals]
    .map(([id, total]) => ({
      id,
      titleShare: total.titles / seasons,
      avgPoints: total.points / seasons,
      avgWins: total.wins / seasons,
      avgPoles: total.poles / seasons,
      avgFinish: total.finishes > 0 ? total.positions / total.finishes : null,
      avgPlacesGained: total.finishes > 0 ? total.placesGained / total.finishes : null,
      aheadOfTeammate: total.ahead / seasons,
      behindTeammate: total.behind / seasons,
    }))
    .sort((a, b) => b.titleShare - a.titleShare || b.avgPoints - a.avgPoints);

  const teams = [...teamTotals]
    .map(([id, total]) => ({
      id,
      titleShare: total.titles / seasons,
      avgPoints: total.points / seasons,
      avgWins: total.wins / seasons,
      avgPoles: total.poles / seasons,
      avgFinish: total.finishes > 0 ? total.positions / total.finishes : null,
      avgPlacesGained: total.finishes > 0 ? total.placesGained / total.finishes : null,
      avgDnfs: total.dnfs / seasons,
    }))
    .sort((a, b) => b.titleShare - a.titleShare || b.avgPoints - a.avgPoints);

  return {
    drivers,
    teams,
    poleWinShare: poleWins / races,
    frontRowWinShare: frontRowWins / races,
    averagePlacesMoved: placesMoved / finishes,
  };
}
