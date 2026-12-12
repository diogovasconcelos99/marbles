/**
 * Builders for `careerStats` results, for view tests that mock the engine. Every number defaults to
 * zero, so a test sets only the values it checks.
 */
import type {
  CareerStats,
  Champion,
  DriverSeason,
  DriverStats,
  HeadToHead,
  TeamSeason,
  TeamStats,
} from '../../engine';

export const noHeadToHead: HeadToHead = {
  racesAhead: 0,
  racesBehind: 0,
  qualifyingAhead: 0,
  qualifyingBehind: 0,
  seasonsAhead: 0,
  seasonsBehind: 0,
};

export const fakeDriverSeason = (overrides: Partial<DriverSeason> = {}): DriverSeason => ({
  year: 2026,
  teamId: 'alpha',
  racePace: 0,
  qualifyingPace: 0,
  position: 0,
  points: 0,
  starts: 0,
  wins: 0,
  podiums: 0,
  dnfs: 0,
  poles: 0,
  frontRows: 0,
  winsFromPole: 0,
  complete: true,
  headToHead: noHeadToHead,
  ...overrides,
});

export const fakeDriverStats = (id: string, overrides: Partial<DriverStats> = {}): DriverStats => ({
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
  headToHead: noHeadToHead,
  longestWinStreak: 0,
  mostConsecutiveTitles: 0,
  bySeason: [],
  ...overrides,
});

export const fakeTeamSeason = (overrides: Partial<TeamSeason> = {}): TeamSeason => ({
  year: 2026,
  driverIds: [],
  carRating: 0,
  reliability: 0,
  position: 0,
  points: 0,
  starts: 0,
  wins: 0,
  podiums: 0,
  oneTwos: 0,
  dnfs: 0,
  poles: 0,
  complete: true,
  ...overrides,
});

export const fakeTeamStats = (id: string, overrides: Partial<TeamStats> = {}): TeamStats => ({
  id,
  seasons: 0,
  starts: 0,
  wins: 0,
  podiums: 0,
  oneTwos: 0,
  dnfs: 0,
  poles: 0,
  points: 0,
  titles: 0,
  mostConsecutiveTitles: 0,
  bySeason: [],
  ...overrides,
});

export const fakeCareerStats = ({
  drivers = [],
  teams = [],
  champions = [],
}: {
  drivers?: readonly DriverStats[];
  teams?: readonly TeamStats[];
  champions?: readonly Champion[];
}): CareerStats => ({
  drivers: new Map(drivers.map((d) => [d.id, d])),
  teams: new Map(teams.map((t) => [t.id, t])),
  champions,
});
