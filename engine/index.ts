/*
 * Public API of the engine: what the UI, the scripts and the integration tests use. Everything
 * else stays internal to the engine, whose own tests import from each module directly.
 */
export { ageIn } from './ageing';
export { careerSeason, careerSeasons, careerStartYear, type Career } from './career';
export { developCars, isRegulationYear } from './development';
export {
  isActive,
  isProspect,
  isRookieIn,
  overallPace,
  type Driver,
  type Entry,
  type RaceResult,
  type RetirementReason,
  type Season,
} from './domain';
export { freeAgentsOf } from './freeAgents';
export {
  advanceRace,
  advanceToSeasonEnd,
  createGameState,
  deserializeGameState,
  retirePlayer,
  runOffSeason,
  serializeGameState,
  simulateSeasons,
  startCareer,
  startNextSeason,
  upcomingPlayerMarket,
  type GameState,
  type OffSeason,
} from './gameState';
export { SIT_OUT, type ContractOffer, type PlayerChoice, type PlayerMarket } from './market';
export { average, byId, compareIds, rankAmong, standardDeviation } from './math';

export { createRng, type Rng } from './rng';
export {
  driversOfTeam,
  isSeasonComplete,
  lastSeasonsRaced,
  simulateSeason,
  teamOfDriver,
} from './season';
export { loadSeedWorld, SEED_YEAR } from './seed';
export { constructorStandings, driverStandings, type Standing } from './standings';
export {
  careerStats,
  expectedPositions,
  noDriverStats,
  type CareerStats,
  type Champion,
  type DriverSeason,
  type DriverStats,
  type HeadToHead,
  type TeamSeason,
  type TeamStats,
} from './stats';
export { type World } from './world';
