/** Aggregates many simulated seasons into the numbers used to judge balance. */
import { careerStats, createRng, SEED_YEAR, simulateSeason, type World } from '../engine';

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
  /**
   * Average races per season starting ahead of and behind the teammate on the grid, when both set
   * a qualifying time.
   */
  readonly qualifyingAheadOfTeammate: number;
  readonly qualifyingBehindTeammate: number;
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
  /*
   * Titles, points, wins, poles, DNFs and the teammate head-to-head come from the engine's own
   * stats, one season at a time so the seasons never have to be kept. Finishing places and places
   * gained are counted here, as the engine's stats do not total them.
   */
  const newPlaces = () => ({ positions: 0, finishes: 0, placesGained: 0 });
  const driverTotals = new Map(
    world.entries.map(({ driverId }) => [
      driverId,
      {
        titles: 0,
        points: 0,
        wins: 0,
        poles: 0,
        ahead: 0,
        behind: 0,
        qualifyingAhead: 0,
        qualifyingBehind: 0,
        ...newPlaces(),
      },
    ]),
  );
  const teamTotals = new Map(
    world.teams.map((team) => [
      team.id,
      { titles: 0, points: 0, wins: 0, poles: 0, dnfs: 0, ...newPlaces() },
    ]),
  );
  let races = 0;
  let poleWins = 0;
  let frontRowWins = 0;
  let placesMoved = 0;
  let finishes = 0;

  for (let i = 0; i < seasons; i++) {
    const { season } = simulateSeason(world, SEED_YEAR, createRng((firstSeed + i) >>> 0));
    const stats = careerStats([season], world.points);

    for (const [id, total] of driverTotals) {
      const driver = stats.drivers.get(id);
      if (!driver) continue;
      total.titles += driver.titles;
      total.points += driver.points;
      total.wins += driver.wins;
      total.poles += driver.poles;
      total.ahead += driver.headToHead.racesAhead;
      total.behind += driver.headToHead.racesBehind;
      total.qualifyingAhead += driver.headToHead.qualifyingAhead;
      total.qualifyingBehind += driver.headToHead.qualifyingBehind;
    }
    for (const [id, total] of teamTotals) {
      const team = stats.teams.get(id);
      if (!team) continue;
      total.titles += team.titles;
      total.points += team.points;
      total.wins += team.wins;
      total.poles += team.poles;
      total.dnfs += team.dnfs;
    }

    for (const { grid, classified } of season.results) {
      races += 1;
      const winnerStart = grid.findIndex((car) => car.driverId === classified[0]?.driverId);
      if (winnerStart === 0) poleWins += 1;
      if (winnerStart === 0 || winnerStart === 1) frontRowWins += 1;
      classified.forEach(({ driverId, teamId }, index) => {
        const placesGained = grid.findIndex((car) => car.driverId === driverId) - index;
        placesMoved += Math.abs(placesGained);
        finishes += 1;
        for (const total of [driverTotals.get(driverId), teamTotals.get(teamId)]) {
          if (!total) continue;
          total.placesGained += placesGained;
          total.positions += index + 1;
          total.finishes += 1;
        }
      });
    }
  }

  const averages = (total: { titles: number; points: number; wins: number; poles: number }) => ({
    titleShare: total.titles / seasons,
    avgPoints: total.points / seasons,
    avgWins: total.wins / seasons,
    avgPoles: total.poles / seasons,
  });
  const places = (total: ReturnType<typeof newPlaces>) => ({
    avgFinish: total.finishes > 0 ? total.positions / total.finishes : null,
    avgPlacesGained: total.finishes > 0 ? total.placesGained / total.finishes : null,
  });
  const byTitlesThenPoints = (a: DriverStats | TeamStats, b: DriverStats | TeamStats) =>
    b.titleShare - a.titleShare || b.avgPoints - a.avgPoints;

  const drivers = [...driverTotals]
    .map(([id, total]): DriverStats => ({
      id,
      ...averages(total),
      ...places(total),
      aheadOfTeammate: total.ahead / seasons,
      behindTeammate: total.behind / seasons,
      qualifyingAheadOfTeammate: total.qualifyingAhead / seasons,
      qualifyingBehindTeammate: total.qualifyingBehind / seasons,
    }))
    .sort(byTitlesThenPoints);
  const teams = [...teamTotals]
    .map(([id, total]): TeamStats => ({
      id,
      ...averages(total),
      ...places(total),
      avgDnfs: total.dnfs / seasons,
    }))
    .sort(byTitlesThenPoints);

  return {
    drivers,
    teams,
    poleWinShare: poleWins / races,
    frontRowWinShare: frontRowWins / races,
    averagePlacesMoved: placesMoved / finishes,
  };
}
