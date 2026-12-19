/**
 * Public API of the racing context. Import from here, never from its files.
 *
 * A race weekend: circuits, entries, qualifying and the race, their results, points and standings.
 */
export {
  raceBalanceSchema,
  type AiStrategyBalance,
  type OvertakingBalance,
  type TyreBalance,
} from './balance';
export { carAndDriverPace } from './pace';
export { simulateQualifying, type QualifyingInput, type QualifyingOutcome } from './qualifying';
export { simulateRace, type PlayerStrategy, type RaceInput } from './race';
export {
  applyRaceAction,
  createRace,
  currentCompound,
  isRaceFinished,
  raceResultOf,
  runToFlag,
  stepLap,
  strategyActions,
  strategyProblems,
  type RaceSetup,
} from './raceState';
export {
  carStateSchema,
  circuitSchema,
  entrySchema,
  failuresAreBackOfGrid,
  plannedStopSchema,
  pointsSchema,
  raceActionSchema,
  raceDetailsSchema,
  raceResultSchema,
  raceStateSchema,
  strategyCodeSchema,
  strategySchema,
  tyreCompoundSchema,
  type CarState,
  type Circuit,
  type Entry,
  type PlannedStop,
  type PointsSystem,
  type RaceAction,
  type RaceDetails,
  type RaceResult,
  type RaceState,
  type Strategy,
  type TyreCompound,
} from './schema';
export {
  aiStrategies,
  strategyOptions,
  strategyTimeBehindFastestInSeconds,
  type AiStrategySetup,
  type StrategyOption,
} from './strategyOptions';
export { stintsOf, type Stint } from './stints';
export { strategyCode, strategyOfCode } from './strategyCode';
export { lapTime, wearMultiplier, type LapInput } from './tyres';
export { constructorStandings, driverStandings, type Standing } from './standings';
