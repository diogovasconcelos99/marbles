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
import {
  compareIds,
  longestRunAcross,
  sum,
  summariseRuns,
  sumBy,
  type RunSummary,
} from '../shared';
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

/** One driver's season, with what their career totals need from it beyond the line. */
interface DriverSeasonStats {
  readonly driverId: string;
  readonly line: DriverSeason;
  /** Finishes that scored. */
  readonly pointsFinishes: number;
  readonly finishCount: number;
  readonly finishPositionSum: number;
  /** Null if the driver finished no race that season. */
  readonly bestFinish: number | null;
  /** Races started; a grid slot is counted for every race of the season. */
  readonly gridCount: number;
  /** 1-based grid positions of those races, added up. */
  readonly gridPositionSum: number;
  /** Where the driver's runs of race wins sit in the season. */
  readonly winRuns: RunSummary;
}

/*
 * Everything the career totals need from one season, in entry order. A season object never
 * changes once made (every race and winter makes a new one), so this is worked out once per
 * season object and points system and kept while the season is referenced.
 */
interface SeasonStats {
  readonly drivers: readonly DriverSeasonStats[];
  readonly teams: readonly { readonly teamId: string; readonly line: TeamSeason }[];
  /** Undefined until the season is complete. */
  readonly champion: Champion | undefined;
}

interface TitleTotals {
  readonly titles: number;
  readonly mostConsecutiveTitles: number;
}

/** Each driver's and team's per-season shares, gathered over seasons in order. */
interface GatheredSeasons {
  /** In order of first entry, as the stats maps are. */
  readonly driverSeasonsById: ReadonlyMap<string, readonly DriverSeasonStats[]>;
  readonly teamSeasonsById: ReadonlyMap<string, readonly TeamSeason[]>;
  /** One per completed season, oldest first. */
  readonly champions: readonly Champion[];
}

interface HistoryStats {
  readonly gathered: GatheredSeasons;
  readonly stats: CareerStats;
  readonly driverTitles: ReadonlyMap<string, TitleTotals>;
  readonly teamTitles: ReadonlyMap<string, TitleTotals>;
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
): DriverSeasonStats {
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
    driverId,
    line,
    pointsFinishes: scored,
    finishCount: finishes.length,
    finishPositionSum: sum(finishes),
    bestFinish: finishes.length > 0 ? Math.min(...finishes) : null,
    gridCount: gridPositions.length,
    gridPositionSum: sum(gridPositions),
    winRuns: summariseRuns(wonRace),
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

const NO_TITLES: TitleTotals = { titles: 0, mostConsecutiveTitles: 0 };

/*
 * Titles and the longest unbroken run of them for every id, from the title winners of the
 * completed seasons in order, in one pass: only one id wins each season, so a run goes on while
 * the same id keeps winning.
 */
function titleTotalsById(winnerIds: readonly string[]): ReadonlyMap<string, TitleTotals> {
  const totals = new Map<string, TitleTotals>();
  let currentRun = 0;
  winnerIds.forEach((winnerId, index) => {
    currentRun = winnerIds[index - 1] === winnerId ? currentRun + 1 : 1;
    const previous = totals.get(winnerId) ?? NO_TITLES;
    totals.set(winnerId, {
      titles: previous.titles + 1,
      mostConsecutiveTitles: Math.max(previous.mostConsecutiveTitles, currentRun),
    });
  });
  return totals;
}

function computeSeasonStats(season: Season, points: PointsSystem): SeasonStats {
  const drivers = driverStandings(season, points);
  const teams = constructorStandings(season, points);

  let champion: Champion | undefined;
  const driverChampion = drivers[0];
  const constructorChampion = teams[0];
  if (isSeasonComplete(season) && driverChampion && constructorChampion) {
    const driverTeamId = teamOfDriver(season, driverChampion.id);
    if (driverTeamId === undefined) {
      throw new RangeError(`The ${season.year} champion ${driverChampion.id} is not entered`);
    }
    champion = {
      year: season.year,
      driverId: driverChampion.id,
      driverTeamId,
      constructorId: constructorChampion.id,
    };
  }

  return {
    drivers: season.entries.map((entry) => driverSeason(season, entry, drivers, points)),
    teams: teamsOf(season).map((teamId) => ({ teamId, line: teamSeason(season, teamId, teams) })),
    champion,
  };
}

/*
 * Keyed by points system first, as the same season scores differently under another one. Both
 * levels are weak, so a season or points system no longer referenced drops out with its stats.
 */
const seasonStatsCache = new WeakMap<PointsSystem, WeakMap<Season, SeasonStats>>();

function seasonStatsOf(season: Season, points: PointsSystem): SeasonStats {
  let seasonsForPoints = seasonStatsCache.get(points);
  if (!seasonsForPoints) {
    seasonsForPoints = new WeakMap();
    seasonStatsCache.set(points, seasonsForPoints);
  }
  let stats = seasonsForPoints.get(season);
  if (!stats) {
    stats = computeSeasonStats(season, points);
    seasonsForPoints.set(season, stats);
  }
  return stats;
}

function gatherSeasons(seasons: readonly Season[], points: PointsSystem): GatheredSeasons {
  const driverSeasonsById = new Map<string, DriverSeasonStats[]>();
  const teamSeasonsById = new Map<string, TeamSeason[]>();
  const champions: Champion[] = [];

  for (const season of seasons) {
    const seasonStats = seasonStatsOf(season, points);
    for (const driverSeasonStats of seasonStats.drivers) {
      const driverSeasons = driverSeasonsById.get(driverSeasonStats.driverId) ?? [];
      driverSeasons.push(driverSeasonStats);
      driverSeasonsById.set(driverSeasonStats.driverId, driverSeasons);
    }
    for (const { teamId, line } of seasonStats.teams) {
      const teamSeasons = teamSeasonsById.get(teamId) ?? [];
      teamSeasons.push(line);
      teamSeasonsById.set(teamId, teamSeasons);
    }
    if (seasonStats.champion) champions.push(seasonStats.champion);
  }
  return { driverSeasonsById, teamSeasonsById, champions };
}

function driverTotals(
  id: string,
  seasonsRaced: readonly DriverSeasonStats[],
  { titles, mostConsecutiveTitles }: TitleTotals,
): DriverStats {
  const lines = seasonsRaced.map((s) => s.line);
  const finishCount = sumBy(seasonsRaced, (s) => s.finishCount);
  const gridCount = sumBy(seasonsRaced, (s) => s.gridCount);
  const seasonBestFinishes = seasonsRaced.flatMap((s) =>
    s.bestFinish === null ? [] : [s.bestFinish],
  );
  return {
    id,
    seasons: lines.length,
    starts: sumBy(lines, (l) => l.starts),
    wins: sumBy(lines, (l) => l.wins),
    podiums: sumBy(lines, (l) => l.podiums),
    pointsFinishes: sumBy(seasonsRaced, (s) => s.pointsFinishes),
    dnfs: sumBy(lines, (l) => l.dnfs),
    points: sumBy(lines, (l) => l.points),
    titles,
    bestFinish: seasonBestFinishes.length > 0 ? Math.min(...seasonBestFinishes) : null,
    /* Whole-number sums, so the same to the bit as averaging every finish in one list. */
    avgFinish:
      finishCount > 0 ? sumBy(seasonsRaced, (s) => s.finishPositionSum) / finishCount : null,
    poles: sumBy(lines, (l) => l.poles),
    frontRows: sumBy(lines, (l) => l.frontRows),
    winsFromPole: sumBy(lines, (l) => l.winsFromPole),
    avgGrid: gridCount > 0 ? sumBy(seasonsRaced, (s) => s.gridPositionSum) / gridCount : null,
    teamIds: [...new Set(lines.map((l) => l.teamId))],
    headToHead: lines.reduce((total, l) => addHeadToHead(total, l.headToHead), NO_H2H),
    longestWinStreak: longestRunAcross(seasonsRaced.map((s) => s.winRuns)),
    mostConsecutiveTitles,
    bySeason: lines,
  };
}

function teamTotals(id: string, lines: readonly TeamSeason[], titles: TitleTotals): TeamStats {
  return {
    id,
    seasons: lines.length,
    starts: sumBy(lines, (l) => l.starts),
    wins: sumBy(lines, (l) => l.wins),
    podiums: sumBy(lines, (l) => l.podiums),
    oneTwos: sumBy(lines, (l) => l.oneTwos),
    dnfs: sumBy(lines, (l) => l.dnfs),
    poles: sumBy(lines, (l) => l.poles),
    points: sumBy(lines, (l) => l.points),
    ...titles,
    bySeason: lines,
  };
}

const titlesOf = (titleTotals: ReadonlyMap<string, TitleTotals>, id: string) =>
  titleTotals.get(id) ?? NO_TITLES;

function totalsOf(gathered: GatheredSeasons): CareerStats {
  const driverTitles = titleTotalsById(gathered.champions.map((c) => c.driverId));
  const teamTitles = titleTotalsById(gathered.champions.map((c) => c.constructorId));
  return {
    drivers: new Map(
      [...gathered.driverSeasonsById].map(([id, seasonsRaced]) => [
        id,
        driverTotals(id, seasonsRaced, titlesOf(driverTitles, id)),
      ]),
    ),
    teams: new Map(
      [...gathered.teamSeasonsById].map(([id, lines]) => [
        id,
        teamTotals(id, lines, titlesOf(teamTitles, id)),
      ]),
    ),
    champions: gathered.champions,
  };
}

/**
 * Totals for every driver and team that has been entered in any of the seasons.
 *
 * Each season's share is worked out once per season object and reused; only the adding up is
 * done on every call. For a running career, `runningCareerStats` reuses the adding up too.
 */
export function careerStats(seasons: readonly Season[], points: PointsSystem): CareerStats {
  return totalsOf(gatherSeasons(seasons, points));
}

/*
 * A career's history array is the same object for every race of a season and only replaced by
 * the winter, so its totals are kept per array, under each points system.
 */
const historyStatsCache = new WeakMap<PointsSystem, WeakMap<readonly Season[], HistoryStats>>();

function historyStatsOf(history: readonly Season[], points: PointsSystem): HistoryStats {
  let historiesForPoints = historyStatsCache.get(points);
  if (!historiesForPoints) {
    historiesForPoints = new WeakMap();
    historyStatsCache.set(points, historiesForPoints);
  }
  let historyStats = historiesForPoints.get(history);
  if (!historyStats) {
    const gathered = gatherSeasons(history, points);
    historyStats = {
      gathered,
      stats: totalsOf(gathered),
      driverTitles: titleTotalsById(gathered.champions.map((c) => c.driverId)),
      teamTitles: titleTotalsById(gathered.champions.map((c) => c.constructorId)),
    };
    historiesForPoints.set(history, historyStats);
  }
  return historyStats;
}

/**
 * The same as `careerStats([...history, currentSeason], points)`, for a running career. The
 * totals over `history` are kept per history array, so after a race only the drivers and teams
 * of the current season are totalled again, and the cost does not grow with the career.
 */
export function runningCareerStats(
  history: readonly Season[],
  currentSeason: Season,
  points: PointsSystem,
): CareerStats {
  const past = historyStatsOf(history, points);
  const current = seasonStatsOf(currentSeason, points);
  const { champion } = current;

  /* Only the drivers and teams of the current season, and so its champions, gain anything. */
  const currentDriverSeasons = new Map<string, DriverSeasonStats[]>();
  for (const driverSeasonStats of current.drivers) {
    const driverSeasons = currentDriverSeasons.get(driverSeasonStats.driverId) ?? [];
    driverSeasons.push(driverSeasonStats);
    currentDriverSeasons.set(driverSeasonStats.driverId, driverSeasons);
  }
  const currentTeamSeasons = new Map<string, TeamSeason[]>();
  for (const { teamId, line } of current.teams) {
    const teamSeasons = currentTeamSeasons.get(teamId) ?? [];
    teamSeasons.push(line);
    currentTeamSeasons.set(teamId, teamSeasons);
  }

  const champions = champion ? [...past.gathered.champions, champion] : past.gathered.champions;
  let { driverTitles, teamTitles } = past;
  if (champion) {
    driverTitles = titleTotalsById(champions.map((c) => c.driverId));
    teamTitles = titleTotalsById(champions.map((c) => c.constructorId));
    /* Champions are always entered, but their titles must be counted again either way. */
    if (!currentDriverSeasons.has(champion.driverId))
      currentDriverSeasons.set(champion.driverId, []);
    if (!currentTeamSeasons.has(champion.constructorId)) {
      currentTeamSeasons.set(champion.constructorId, []);
    }
  }

  /* Copying keeps the order of first entry: drivers new this season go to the end. */
  const drivers = new Map(past.stats.drivers);
  for (const [id, seasonsThisYear] of currentDriverSeasons) {
    const seasonsRaced = [...(past.gathered.driverSeasonsById.get(id) ?? []), ...seasonsThisYear];
    drivers.set(id, driverTotals(id, seasonsRaced, titlesOf(driverTitles, id)));
  }
  const teams = new Map(past.stats.teams);
  for (const [id, linesThisYear] of currentTeamSeasons) {
    const lines = [...(past.gathered.teamSeasonsById.get(id) ?? []), ...linesThisYear];
    teams.set(id, teamTotals(id, lines, titlesOf(teamTitles, id)));
  }

  return { drivers, teams, champions };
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
