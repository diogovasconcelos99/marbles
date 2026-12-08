/** Aggregates many simulated seasons into the numbers used to judge balance. */
import {
  constructorStandings,
  createRng,
  driverStandings,
  simulateSeason,
  type World,
} from '../engine';

export interface DriverStats {
  readonly id: string;
  readonly titleShare: number;
  readonly avgPoints: number;
  readonly avgWins: number;
  /** Over classified finishes only; null if the driver never finished. */
  readonly avgFinish: number | null;
  /** Average races per season ahead of and behind the teammate, when both finished. */
  readonly aheadOfTeammate: number;
  readonly behindTeammate: number;
}

export interface Summary {
  readonly drivers: readonly DriverStats[];
  readonly teamTitleShare: ReadonlyMap<string, number>;
}

export function summarise(world: World, seasons: number, firstSeed: number): Summary {
  const totals = new Map(
    world.entries.map(({ driverId, teamId }) => [
      driverId,
      { teamId, titles: 0, points: 0, wins: 0, positions: 0, finishes: 0, ahead: 0, behind: 0 },
    ]),
  );
  const teamTitles = new Map<string, number>();

  for (let i = 0; i < seasons; i++) {
    const { season } = simulateSeason(world, 2026, createRng((firstSeed + i) >>> 0));

    for (const row of driverStandings(season, world.points)) {
      const total = totals.get(row.id);
      if (!total) continue;
      total.titles += row.position === 1 ? 1 : 0;
      total.points += row.points;
      total.wins += row.finishes[0] ?? 0;
    }

    const champion = constructorStandings(season, world.points)[0];
    if (champion) teamTitles.set(champion.id, (teamTitles.get(champion.id) ?? 0) + 1);

    for (const { classified } of season.results) {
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
      avgFinish: total.finishes > 0 ? total.positions / total.finishes : null,
      aheadOfTeammate: total.ahead / seasons,
      behindTeammate: total.behind / seasons,
    }))
    .sort((a, b) => b.titleShare - a.titleShare || b.avgPoints - a.avgPoints);

  const teamTitleShare = new Map(
    [...teamTitles].sort((a, b) => b[1] - a[1]).map(([id, count]) => [id, count / seasons]),
  );

  return { drivers, teamTitleShare };
}
