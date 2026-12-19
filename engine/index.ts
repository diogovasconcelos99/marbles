/*
 * Public API of the engine: what the UI and the scripts use. It re-exports from the contexts'
 * own public APIs (each folder's index.ts); everything else stays internal to the engine. See
 * ARCHITECTURE.md for the contexts and the direction their dependencies run in.
 */
export {
  advanceRace,
  advanceToSeasonEnd,
  careerSeason,
  careerSeasons,
  careerStartYear,
  createGameState,
  deserializeGameState,
  freeAgentsOf,
  retirePlayer,
  runOffSeason,
  serializeGameState,
  simulateSeasons,
  startCareer,
  startNextSeason,
  upcomingPlayerMarket,
  upcomingRaceWeekend,
  type Career,
  type GameState,
  type OffSeason,
  type UpcomingRaceWeekend,
} from './career';
export {
  ageIn,
  isActive,
  isProspect,
  isRookieIn,
  overallPace,
  type Driver,
  type RetirementReason,
} from './driver';
export { SIT_OUT, type ContractOffer, type PlayerChoice, type PlayerMarket } from './market';
export {
  constructorStandings,
  driverStandings,
  stintsOf,
  strategyOfCode,
  strategyProblems,
  strategyTimeBehindFastestInSeconds,
  tyreCompoundSchema,
  type Circuit,
  type Entry,
  type PlannedStop,
  type RaceDetails,
  type RaceResult,
  type Stint,
  type Standing,
  type Strategy,
  type StrategyOption,
  type TyreCompound,
} from './racing';
export {
  driversOfTeam,
  isSeasonComplete,
  lastSeasonsRaced,
  simulateSeason,
  teamOfDriver,
  type Season,
} from './season';
export {
  average,
  byId,
  compareIds,
  createRng,
  rankAmong,
  standardDeviation,
  type Rng,
} from './shared';
export { developCars, isRegulationYear } from './team';
export {
  careerStats,
  expectedPositions,
  noDriverStats,
  runningCareerStats,
  type CareerStats,
  type Champion,
  type DriverSeason,
  type DriverStats,
  type HeadToHead,
  type TeamSeason,
  type TeamStats,
} from './stats';
export { SEED_YEAR, loadSeedWorld, type World } from './world';
