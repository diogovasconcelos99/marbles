import { advanceRace, createGameState, loadSeedWorld, startCareer, type Career } from '../engine';

/** A seeded career as the given driver, after the given number of races. For tests. */
export function careerAfter(races: number, driverId = 'lando-norris'): Career {
  let state = startCareer(loadSeedWorld(), createGameState(3), driverId, 2026);
  for (let i = 0; i < races; i++) state = advanceRace(state);
  if (!state.career) throw new Error('Expected a career');
  return state.career;
}
