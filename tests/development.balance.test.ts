import { describe, expect, it } from 'vitest';
import { createRng, developCars, loadSeedWorld, type Rng, type World } from '../engine';

/*
 * A balance target of the seed data, not a rule of developCars: with the real field and the tuned
 * development knobs, the slowest car ends a set of regulations around 78. Retuning either may
 * rightly move it, so it lives here with the other balance checks rather than in the unit tests.
 */
const world = loadSeedWorld();
const ratings = (w: World) => w.teams.map((t) => t.carRating);
const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

function lastYear(seed: number, untilYear: number) {
  let current = world;
  let rng: Rng = createRng(seed);
  for (let year = 2027; year <= untilYear; year++) {
    ({ world: current, rng } = developCars(current, year, rng));
  }
  return current;
}

describe('car development balance', () => {
  it('leaves the slowest car around 78 by the last year of a set, on average', () => {
    const slowestIn2035 = Array.from({ length: 200 }, (_, seed) =>
      Math.min(...ratings(lastYear(seed, 2035))),
    );

    expect(mean(slowestIn2035)).toBeGreaterThan(76.5);
    expect(mean(slowestIn2035)).toBeLessThan(79.5);
  });
});
