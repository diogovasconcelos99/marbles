/*
 * Career stats over whole seeded careers, through the real engine. The stats keep each season's
 * share per season object and the history's totals per history array, which is only right if
 * neither is ever changed in place. These runs check both: stats from reused seasons match stats
 * worked out from copies, and the game state is frozen after every step, so any change in place
 * throws.
 */
import { describe, expect, it } from 'vitest';
import {
  advanceRace,
  careerSeasons,
  careerStats,
  createGameState,
  loadSeedWorld,
  runningCareerStats,
  runOffSeason,
  SEED_YEAR,
  startCareer,
  type Career,
  type GameState,
} from '../engine';
import { isSeasonComplete } from '../engine/season';

const world = loadSeedWorld();
const SEASON_COUNT = 30;
/*
 * Thirty seasons through the real engine take a few seconds alone and more on a busy CI runner,
 * past Vitest's 5-second default.
 */
const LONG_CAREER_TIMEOUT_MS = 30_000;

/* Freezes every object and array reachable from `value`, so a write to any of them throws. */
function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const nested of Object.values(value)) deepFreeze(nested);
  }
  return value;
}

function careerOf(state: GameState): Career {
  if (!state.career) throw new RangeError('The career was lost while playing');
  return state.career;
}

/*
 * The stats a career would get from scratch: copies of its seasons share no object with the
 * seasons already counted, so nothing is reused.
 */
const freshStats = (state: GameState) => {
  const career = careerOf(state);
  return careerStats(structuredClone(careerSeasons(career)), career.world.points);
};
const runningStats = (state: GameState) => {
  const career = careerOf(state);
  return runningCareerStats(career.history, career.season, career.world.points);
};

describe('career stats over a long career', () => {
  const testName =
    'match stats worked out from scratch after every race, without changing a frozen state';
  it(testName, { timeout: LONG_CAREER_TIMEOUT_MS }, () => {
    const playerDriverId = world.entries[0]?.driverId ?? '';
    let state = deepFreeze(startCareer(world, createGameState(84), playerDriverId, SEED_YEAR));
    let checks = 0;

    for (let played = 1; played <= SEASON_COUNT; played++) {
      while (!isSeasonComplete(careerOf(state).season)) {
        state = deepFreeze(advanceRace(state));
        /* Every race of the first, second and last seasons; otherwise mid-season once. */
        const raceNumber = careerOf(state).season.results.length;
        if (played <= 2 || played === SEASON_COUNT || raceNumber === 5) {
          expect(runningStats(state)).toEqual(freshStats(state));
          expect(careerStats(careerSeasons(careerOf(state)), world.points)).toEqual(
            freshStats(state),
          );
          checks += 1;
        }
      }
      expect(runningStats(state)).toEqual(freshStats(state));
      if (played < SEASON_COUNT) state = deepFreeze(runOffSeason(state).state);
    }

    expect(careerOf(state).history).toHaveLength(SEASON_COUNT - 1);
    expect(checks).toBeGreaterThan(SEASON_COUNT);
  });
});
