/**
 * Career statistics, derived from stored seasons on demand and never saved, so they cannot drift
 * from the results and adding a statistic never changes the save format.
 *
 * Every function takes seasons oldest first: a career's history followed by its current season.
 */
import type { Entry, Season } from './domain';
import { isSeasonComplete } from './season';
import { constructorStandings, driverStandings, type Standing } from './standings';
import type { PointsSystem, World } from './world';

export interface HeadToHead {
  /** Races where both cars finished, split by who finished ahead. */
  readonly racesAhead: number;
  readonly racesBehind: number;
  /** Completed seasons, split by who finished higher in the drivers' standings. */
  readonly seasonsAhead: number;
  readonly seasonsBehind: number;
}

export interface DriverSeason {
  readonly year: number;
  readonly teamId: string;
  /** The driver's skill that season. */
  readonly skill: number;
  /** Position in the drivers' standings; provisional while the season is running. */
  readonly position: number;
  readonly points: number;
  readonly starts: number;
  readonly wins: number;
  readonly podiums: number;
  readonly dnfs: number;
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
  readonly points: number;
  /** Constructors' titles, counted for completed seasons only. */
  readonly titles: number;
  readonly mostConsecutiveTitles: number;
  /** Oldest first. */
  readonly bySeason: readonly TeamSeason[];
}

export interface Champions {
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
  readonly champions: readonly Champions[];
}

const NO_H2H: HeadToHead = { racesAhead: 0, racesBehind: 0, seasonsAhead: 0, seasonsBehind: 0 };

const addHeadToHead = (a: HeadToHead, b: HeadToHead): HeadToHead => ({
  racesAhead: a.racesAhead + b.racesAhead,
  racesBehind: a.racesBehind + b.racesBehind,
  seasonsAhead: a.seasonsAhead + b.seasonsAhead,
  seasonsBehind: a.seasonsBehind + b.seasonsBehind,
});

/** Length of the longest run of `true`. */
function longestRun(flags: readonly boolean[]): number {
  let best = 0;
  let current = 0;
  for (const flag of flags) {
    current = flag ? current + 1 : 0;
    best = Math.max(best, current);
  }
  return best;
}

function driverSeason(
  season: Season,
  entry: Entry,
  standings: readonly Standing[],
  points: PointsSystem,
): { line: DriverSeason; finishes: number[]; wonRace: boolean[]; scored: number } {
  const { driverId, teamId } = entry;
  const teammates = season.entries
    .filter((e) => e.teamId === teamId && e.driverId !== driverId)
    .map((e) => e.driverId);

  const finishes: number[] = [];
  const wonRace: boolean[] = [];
  let dnfs = 0;
  let scored = 0;
  let racesAhead = 0;
  let racesBehind = 0;

  for (const result of season.results) {
    const index = result.classified.findIndex((car) => car.driverId === driverId);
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
    skill: season.ratings.drivers[driverId] ?? 0,
    position: own,
    points: row?.points ?? 0,
    starts: season.results.length,
    wins: finishes.filter((p) => p === 1).length,
    podiums: finishes.filter((p) => p <= 3).length,
    dnfs,
    complete,
    headToHead: { racesAhead, racesBehind, seasonsAhead, seasonsBehind },
  };
  return {
    line,
    finishes,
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
  for (const result of season.results) {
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
    driverIds: season.entries.filter((e) => e.teamId === teamId).map((e) => e.driverId),
    carRating: season.ratings.cars[teamId]?.carRating ?? 0,
    reliability: season.ratings.cars[teamId]?.reliability ?? 0,
    position: row?.position ?? 0,
    points: row?.points ?? 0,
    starts,
    wins,
    podiums,
    oneTwos,
    dnfs,
    complete: isSeasonComplete(season),
  };
}

/** Totals for every driver and team that has been entered in any of the seasons. */
export function careerStats(seasons: readonly Season[], points: PointsSystem): CareerStats {
  const driverLines = new Map<string, ReturnType<typeof driverSeason>[]>();
  const teamLines = new Map<string, TeamSeason[]>();
  const champions: Champions[] = [];

  for (const season of seasons) {
    const drivers = driverStandings(season, points);
    const teams = constructorStandings(season, points);

    for (const entry of season.entries) {
      const lines = driverLines.get(entry.driverId) ?? [];
      lines.push(driverSeason(season, entry, drivers, points));
      driverLines.set(entry.driverId, lines);
    }
    for (const teamId of new Set(season.entries.map((e) => e.teamId))) {
      const lines = teamLines.get(teamId) ?? [];
      lines.push(teamSeason(season, teamId, teams));
      teamLines.set(teamId, lines);
    }

    const driverChampion = drivers[0];
    const constructorChampion = teams[0];
    if (isSeasonComplete(season) && driverChampion && constructorChampion) {
      champions.push({
        year: season.year,
        driverId: driverChampion.id,
        driverTeamId: season.entries.find((e) => e.driverId === driverChampion.id)?.teamId ?? '',
        constructorId: constructorChampion.id,
      });
    }
  }

  const driverTitles = (id: string) => champions.map((c) => c.driverId === id);
  const teamTitles = (id: string) => champions.map((c) => c.constructorId === id);
  const sum = <T>(items: readonly T[], value: (item: T) => number) =>
    items.reduce((total, item) => total + value(item), 0);

  const driverStats = new Map<string, DriverStats>();
  for (const [id, seasonsRaced] of driverLines) {
    const lines = seasonsRaced.map((s) => s.line);
    const finishes = seasonsRaced.flatMap((s) => s.finishes);
    driverStats.set(id, {
      id,
      seasons: lines.length,
      starts: sum(lines, (l) => l.starts),
      wins: sum(lines, (l) => l.wins),
      podiums: sum(lines, (l) => l.podiums),
      pointsFinishes: sum(seasonsRaced, (s) => s.scored),
      dnfs: sum(lines, (l) => l.dnfs),
      points: sum(lines, (l) => l.points),
      titles: driverTitles(id).filter(Boolean).length,
      bestFinish: finishes.length > 0 ? Math.min(...finishes) : null,
      avgFinish: finishes.length > 0 ? sum(finishes, (p) => p) / finishes.length : null,
      teamIds: [...new Set(lines.map((l) => l.teamId))],
      headToHead: lines.reduce((total, l) => addHeadToHead(total, l.headToHead), NO_H2H),
      longestWinStreak: longestRun(seasonsRaced.flatMap((s) => s.wonRace)),
      mostConsecutiveTitles: longestRun(driverTitles(id)),
      bySeason: lines,
    });
  }

  const teamStats = new Map<string, TeamStats>();
  for (const [id, lines] of teamLines) {
    teamStats.set(id, {
      id,
      seasons: lines.length,
      starts: sum(lines, (l) => l.starts),
      wins: sum(lines, (l) => l.wins),
      podiums: sum(lines, (l) => l.podiums),
      oneTwos: sum(lines, (l) => l.oneTwos),
      dnfs: sum(lines, (l) => l.dnfs),
      points: sum(lines, (l) => l.points),
      titles: teamTitles(id).filter(Boolean).length,
      mostConsecutiveTitles: longestRun(teamTitles(id)),
      bySeason: lines,
    });
  }

  return { drivers: driverStats, teams: teamStats, champions };
}

/**
 * Each car's pace before race noise and reliability: the race model's weighted car rating and
 * driver skill, each with its season form, using the ratings the season was raced with.
 */
export function expectedPace(world: World, season: Season, entry: Entry): number {
  const { weights } = world.balance;
  const car = season.ratings.cars[entry.teamId]?.carRating ?? 0;
  const skill = season.ratings.drivers[entry.driverId] ?? 0;
  return (
    weights.car * (car + (season.form.teams[entry.teamId] ?? 0)) +
    weights.driver * (skill + (season.form.drivers[entry.driverId] ?? 0))
  );
}

/** Where each driver and team would rank on pace alone: 1 is the fastest. */
export function expectedPositions(world: World, season: Season) {
  const rank = (scores: Map<string, number>) =>
    new Map(
      [...scores]
        .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
        .map(([id], index) => [id, index + 1]),
    );

  const drivers = new Map(season.entries.map((e) => [e.driverId, expectedPace(world, season, e)]));
  const teams = new Map<string, number>();
  for (const entry of season.entries) {
    teams.set(entry.teamId, (teams.get(entry.teamId) ?? 0) + (drivers.get(entry.driverId) ?? 0));
  }
  return { drivers: rank(drivers), teams: rank(teams) };
}
