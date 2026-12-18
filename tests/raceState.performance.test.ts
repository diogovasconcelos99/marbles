/*
 * A loose guard on the race state's speed, which the 10,000-season balance runs depend on. A
 * hundred seasons of races take well under a second, so only a slowdown of tens of times, such
 * as a loop that grows with the square of the field, gets past the long-test timeout. The real
 * figure against the budget comes from `npm run bench:race`.
 */
import { describe, expect, it } from 'vitest';
import { loadSeedWorld } from '../engine';
import { raceSimulationExecTimes } from '../scripts/raceSimulationExecTimes';
import { LONG_TEST_TIMEOUT_MS } from './timeouts';

const world = loadSeedWorld();
const SEASONS = 100;

describe('race state speed', () => {
  it(
    `runs ${SEASONS} seasons of races to the flag within the long-test timeout`,
    { timeout: LONG_TEST_TIMEOUT_MS },
    () => {
      const races = SEASONS * world.circuits.length;
      const { carLaps } = raceSimulationExecTimes(races, world);

      /* Every race ran to the flag: at least one car on every lap of every race. */
      const totalLaps = SEASONS * world.circuits.reduce((sum, circuit) => sum + circuit.laps, 0);
      expect(carLaps).toBeGreaterThanOrEqual(totalLaps);
    },
  );
});
