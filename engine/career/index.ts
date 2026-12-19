/**
 * Public API of the career context. Import from here, never from its files.
 *
 * The application layer: a career's seasons and the game state the UI drives (starting a career,
 * racing, the off-season, saving).
 */
export { careerSeason, careerSeasons, careerStartYear, type Career } from './career';
export { freeAgentsOf } from './freeAgent';
export {
  MAX_SAVE_LENGTH,
  SCHEMA_VERSION,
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
  upcomingRaceWeekend,
  type GameState,
  type OffSeason,
  type UpcomingRaceWeekend,
} from './gameState';
