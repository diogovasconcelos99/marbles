/**
 * Career statistics, derived from stored seasons on demand and never saved, so they cannot drift
 * from the results and adding a statistic never changes the save format.
 *
 * Every function takes seasons oldest first: a career's history followed by its current season.
 */
import type { Entry, PointsSystem } from '../racing';
import { carAndDriverPace, constructorStandings, driverStandings, type Standing } from '../racing';
import type { Season } from '../season';
import { driversOfTeam, isSeasonComplete, teamOfDriver, teamsOf } from '../season';
import { average, compareIds, longestRun, sumBy } from '../shared';
import type { World } from '../world';

export interface HeadToHead {
  /** Races where both cars finished, split by who finished ahead. */
  readonly racesAhead: number;
  readonly racesBehind: number;
  /**
   * Races where both cars set a qualifying time, split by who started ahead on the grid. A
   * mechanical failure in qualifying is not a qualifying defeat.
   */
  readonly qualifyingAhead: number;
  readonly qualifyingBehind: number;
  /** Completed seasons, split by who finished higher in the drivers' standings. */
  readonly seasonsAhead: number;
  readonly seasonsBehind: number;
}

export interface DriverSeason {
  readonly year: number;
  readonly teamId: string;
  /** The driver's race pace that season. */
  readonly racePace: number;
  /** The driver's qualifying pace that season. */
  readonly qualifyingPace: number;
  /** Position in the drivers' standings; provisional while the season is running. */
  readonly position: number;
  readonly points: number;
  readonly starts: number;
  readonly wins: number;
  readonly podiums: number;
  readonly dnfs: number;
  /** Races started first on the grid. */
  readonly poles: number;
  /** Races started first or second on the grid. */
  readonly frontRows: number;
  /** Races won from pole. */
  readonly winsFromPole: number;
  readonly complete: boolean;
  readonly headToHead: HeadToHead;
}

export interface DriverStats {
  readonly id: string;
  readonly seasons: number;
  readonly starts: number;
  readonly wins: number;
  readonly podiums: number;
  /** Finishes that scored. */
  readonly pointsFinishes: number;
  readonly dnfs: number;
  readonly points: number;
  /** Drivers' titles, counted for completed seasons only. */
  readonly titles: number;
  /** Null until the driver has finished a race. */
  readonly bestFinish: number | null;
  /** Over finished races only. Null until the driver has finished a race. */
  readonly avgFinish: number | null;
  readonly poles: number;
  readonly frontRows: number;
  /** Races won from pole. Divided by `poles`, it is how often pole turns into a win. */
  readonly winsFromPole: number;
  /** Over every race started. Null until the driver has started a race. */
  readonly avgGrid: number | null;
  /** Teams driven for, in the order first driven for. */
  readonly teamIds: readonly string[];
  readonly headToHead: HeadToHead;
  /** Most races won in a row, counting only races the driver was entered in. */
  readonly longestWinStreak: number;
  readonly mostConsecutiveTitles: number;
  /** Oldest first. */
  readonly bySeason: readonly DriverSeason[];
}

export interface TeamSeason {
  readonly year: number;
  /** The drivers entered for the team that season, in entry order. */
  readonly driverIds: readonly string[];
  /** The car's ratings that season. */
  readonly carRating: number;
  readonly reliability: number;
  /** Position in the constructors' standings; provisional while the season is running. */
  readonly position: number;
  readonly points: number;
  /** Car-races: two cars in one race count as two. */
  readonly starts: number;
  readonly wins: number;
  readonly podiums: number;
  readonly oneTwos: number;
  readonly dnfs: number;
  /** Races where one of the team's cars started on pole. */
  readonly poles: number;
  readonly complete: boolean;
}

export interface TeamStats {
  readonly id: string;
  readonly seasons: number;
  readonly starts: number;
  readonly wins: number;
  readonly podiums: number;
  readonly oneTwos: number;
  readonly dnfs: number;
  readonly poles: number;
  readonly points: number;
  /** Constructors' titles, counted for completed seasons only. */
  readonly titles: number;
  readonly mostConsecutiveTitles: number;
  /** Oldest first. */
  readonly bySeason: readonly TeamSeason[];
}

export interface Champion {
  readonly year: number;
  readonly driverId: string;
  /** The team the champion drove for. */
  readonly driverTeamId: string;
  readonly constructorId: string;
}

export interface CareerStats {
  readonly drivers: ReadonlyMap<string, DriverStats>;
  readonly teams: ReadonlyMap<string, TeamStats>;
  /** One line per completed season, oldest first. */
  readonly champions: readonly Champion[];
}

const NO_H2H: HeadToHead = {
  racesAhead: 0,
  racesBehind: 0,
  qualifyingAhead: 0,
  qualifyingBehind: 0,
  seasonsAhead: 0,
  seasonsBehind: 0,
};

const addHeadToHead = (a: HeadToHead, b: HeadToHead): HeadToHead => ({
  racesAhead: a.racesAhead + b.racesAhead,
  racesBehind: a.racesBehind + b.racesBehind,
  qualifyingAhead: a.qualifyingAhead + b.qualifyingAhead,
  qualifyingBehind: a.qualifyingBehind + b.qualifyingBehind,
  seasonsAhead: a.seasonsAhead + b.seasonsAhead,
  seasonsBehind: a.seasonsBehind + b.seasonsBehind,
});

function driverSeason(
  season: Season,
  entry: Entry,
  standings: readonly Standing[],
  points: PointsSystem,
): {
  line: DriverSeason;
  finishes: number[];
  /** 1-based grid position of every race started. */
  gridPositions: number[];
  wonRace: boolean[];
  scored: number;
} {
  const { driverId, teamId } = entry;
  const teammates = driversOfTeam(season, teamId).filter((id) => id !== driverId);

  const finishes: number[] = [];
  const gridPositions: number[] = [];
  const wonRace: boolean[] = [];
  let winsFromPole = 0;
  let dnfs = 0;
  let scored = 0;
  let racesAhead = 0;
  let racesBehind = 0;
  let qualifyingAhead = 0;
  let qualifyingBehind = 0;

  for (const result of season.results) {
    const index = result.classified.findIndex((car) => car.driverId === driverId);
    const gridIndex = result.grid.findIndex((car) => car.driverId === driverId);
    gridPositions.push(gridIndex + 1);
    /* Results recorded before qualifying failures were kept have none. */
    const setNoTime = new Set((result.qualifyingFailures ?? []).map((car) => car.driverId));
    for (const teammate of teammates) {
      if (setNoTime.has(driverId) || setNoTime.has(teammate)) continue;
      const otherGrid = result.grid.findIndex((car) => car.driverId === teammate);
      if (otherGrid < 0) continue;
      if (gridIndex < otherGrid) qualifyingAhead += 1;
      else qualifyingBehind += 1;
    }
    if (gridIndex === 0 && index === 0) winsFromPole += 1;
    wonRace.push(index === 0);
    if (index < 0) {
      dnfs += 1;
      continue;
    }
    finishes.push(index + 1);
    if ((points.race[index] ?? 0) > 0) scored += 1;

    for (const teammate of teammates) {
      const other = result.classified.findIndex((car) => car.driverId === teammate);
      if (other < 0) continue;
      if (index < other) racesAhead += 1;
      else racesBehind += 1;
    }
  }

  const complete = isSeasonComplete(season);
  const position = (id: string) => standings.find((row) => row.id === id)?.position ?? 0;
  const own = position(driverId);
  const seasonsAhead = complete ? teammates.filter((t) => own < position(t)).length : 0;
  const seasonsBehind = complete ? teammates.filter((t) => own > position(t)).length : 0;
  const row = standings.find((r) => r.id === driverId);

  const line: DriverSeason = {
    year: season.year,
    teamId,
    racePace: season.ratings.race[driverId] ?? 0,
    qualifyingPace: season.ratings.qualifying[driverId] ?? 0,
    position: own,
    points: row?.points ?? 0,
    starts: season.results.length,
    wins: finishes.filter((p) => p === 1).length,
    podiums: finishes.filter((p) => p <= 3).length,
    dnfs,
    poles: gridPositions.filter((p) => p === 1).length,
    frontRows: gridPositions.filter((p) => p <= 2).length,
    winsFromPole,
    complete,
    headToHead: {
      racesAhead,
      racesBehind,
      qualifyingAhead,
      qualifyingBehind,
      seasonsAhead,
      seasonsBehind,
    },
  };
  return {
    line,
    finishes,
    gridPositions,
    wonRace,
    scored,
  };
}

function teamSeason(season: Season, teamId: string, standings: readonly Standing[]): TeamSeason {
  let wins = 0;
  let podiums = 0;
  let oneTwos = 0;
  let dnfs = 0;
  let starts = 0;
  let poles = 0;
  for (const result of season.results) {
    if (result.grid[0]?.teamId === teamId) poles += 1;
    result.classified.forEach((car, index) => {
      if (car.teamId !== teamId) return;
      starts += 1;
      if (index === 0) wins += 1;
      if (index < 3) podiums += 1;
    });
    for (const car of result.retired) {
      if (car.teamId !== teamId) continue;
      starts += 1;
      dnfs += 1;
    }
    if (result.classified[0]?.teamId === teamId && result.classified[1]?.teamId === teamId) {
      oneTwos += 1;
    }
  }
  const row = standings.find((r) => r.id === teamId);
  return {
    year: season.year,
    driverIds: driversOfTeam(season, teamId),
    carRating: season.ratings.cars[teamId]?.carRating ?? 0,
    reliability: season.ratings.cars[teamId]?.reliability ?? 0,
    position: row?.position ?? 0,
    points: row?.points ?? 0,
    starts,
    wins,
    podiums,
    oneTwos,
    dnfs,
    poles,
    complete: isSeasonComplete(season),
  };
}

/** The stats of a driver who has not been entered in any season yet: all zeros and no seasons. */
export function noDriverStats(id: string): DriverStats {
  return {
    id,
    seasons: 0,
    starts: 0,
    wins: 0,
    podiums: 0,
    pointsFinishes: 0,
    dnfs: 0,
    points: 0,
    titles: 0,
    bestFinish: null,
    avgFinish: null,
    poles: 0,
    frontRows: 0,
    winsFromPole: 0,
    avgGrid: null,
    teamIds: [],
    headToHead: NO_H2H,
    longestWinStreak: 0,
    mostConsecutiveTitles: 0,
    bySeason: [],
  };
}

/** Totals for every driver and team that has been entered in any of the seasons. */
export function careerStats(seasons: readonly Season[], points: PointsSystem): CareerStats {
  const driverLines = new Map<string, ReturnType<typeof driverSeason>[]>();
  const teamLines = new Map<string, TeamSeason[]>();
  const champions: Champion[] = [];

  for (const season of seasons) {
    const drivers = driverStandings(season, points);
    const teams = constructorStandings(season, points);

    for (const entry of season.entries) {
      const lines = driverLines.get(entry.driverId) ?? [];
      lines.push(driverSeason(season, entry, drivers, points));
      driverLines.set(entry.driverId, lines);
    }
    for (const teamId of teamsOf(season)) {
      const lines = teamLines.get(teamId) ?? [];
      lines.push(teamSeason(season, teamId, teams));
      teamLines.set(teamId, lines);
    }

    const driverChampion = drivers[0];
    const constructorChampion = teams[0];
    if (isSeasonComplete(season) && driverChampion && constructorChampion) {
      const driverTeamId = teamOfDriver(season, driverChampion.id);
      if (driverTeamId === undefined) {
        throw new RangeError(`The ${season.year} champion ${driverChampion.id} is not entered`);
      }
      champions.push({
        year: season.year,
        driverId: driverChampion.id,
        driverTeamId,
        constructorId: constructorChampion.id,
      });
    }
  }

  /* For each completed season in order, whether it was a title: built once per driver or team. */
  const driverTitles = (id: string) => champions.map((c) => c.driverId === id);
  const teamTitles = (id: string) => champions.map((c) => c.constructorId === id);
  const titleTotals = (titleSeasons: readonly boolean[]) => ({
    titles: titleSeasons.filter(Boolean).length,
    mostConsecutiveTitles: longestRun(titleSeasons),
  });

  const driverStats = new Map<string, DriverStats>();
  for (const [id, seasonsRaced] of driverLines) {
    const lines = seasonsRaced.map((s) => s.line);
    const finishes = seasonsRaced.flatMap((s) => s.finishes);
    const gridPositions = seasonsRaced.flatMap((s) => s.gridPositions);
    const { titles, mostConsecutiveTitles } = titleTotals(driverTitles(id));
    driverStats.set(id, {
      id,
      seasons: lines.length,
      starts: sumBy(lines, (l) => l.starts),
      wins: sumBy(lines, (l) => l.wins),
      podiums: sumBy(lines, (l) => l.podiums),
      pointsFinishes: sumBy(seasonsRaced, (s) => s.scored),
      dnfs: sumBy(lines, (l) => l.dnfs),
      points: sumBy(lines, (l) => l.points),
      titles,
      bestFinish: finishes.length > 0 ? Math.min(...finishes) : null,
      avgFinish: finishes.length > 0 ? average(finishes) : null,
      poles: sumBy(lines, (l) => l.poles),
      frontRows: sumBy(lines, (l) => l.frontRows),
      winsFromPole: sumBy(lines, (l) => l.winsFromPole),
      avgGrid: gridPositions.length > 0 ? average(gridPositions) : null,
      teamIds: [...new Set(lines.map((l) => l.teamId))],
      headToHead: lines.reduce((total, l) => addHeadToHead(total, l.headToHead), NO_H2H),
      longestWinStreak: longestRun(seasonsRaced.flatMap((s) => s.wonRace)),
      mostConsecutiveTitles,
      bySeason: lines,
    });
  }

  const teamStats = new Map<string, TeamStats>();
  for (const [id, lines] of teamLines) {
    teamStats.set(id, {
      id,
      seasons: lines.length,
      starts: sumBy(lines, (l) => l.starts),
      wins: sumBy(lines, (l) => l.wins),
      podiums: sumBy(lines, (l) => l.podiums),
      oneTwos: sumBy(lines, (l) => l.oneTwos),
      dnfs: sumBy(lines, (l) => l.dnfs),
      poles: sumBy(lines, (l) => l.poles),
      points: sumBy(lines, (l) => l.points),
      ...titleTotals(teamTitles(id)),
      bySeason: lines,
    });
  }

  return { drivers: driverStats, teams: teamStats, champions };
}

/**
 * Each car's race pace before noise and reliability, from the ratings the season was raced with.
 * The same formula the race uses.
 */
export function expectedPace(world: World, season: Season, entry: Entry): number {
  return carAndDriverPace(world.balance.weights, season, entry, 'race');
}

/** Where each driver and team would rank on pace alone: 1 is the fastest. */
export function expectedPositions(world: World, season: Season) {
  const rank = (scores: Map<string, number>) =>
    new Map(
      [...scores]
        .sort((a, b) => b[1] - a[1] || compareIds(a[0], b[0]))
        .map(([id], index) => [id, index + 1]),
    );

  const drivers = new Map(season.entries.map((e) => [e.driverId, expectedPace(world, season, e)]));
  const teams = new Map<string, number>();
  for (const entry of season.entries) {
    teams.set(entry.teamId, (teams.get(entry.teamId) ?? 0) + (drivers.get(entry.driverId) ?? 0));
  }
  return { drivers: rank(drivers), teams: rank(teams) };
}
