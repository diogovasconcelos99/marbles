import { describe, expect, it } from 'vitest';
import { developCars, isRegulationYear } from './development';
import { MAX_RATING } from './domain';
import { closeGap, standardDeviation } from './math';
import { createRng, type Rng } from './rng';
import { loadSeedWorld } from './seed';
import type { World } from './world';

const world = loadSeedWorld();
const ratings = (w: World) => w.teams.map((t) => t.carRating);
const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** Develops the seed world year after year, from 2027. */
function decades(seed: number, years: number) {
  let current = world;
  let rng: Rng = createRng(seed);
  const seasons: World[] = [];
  for (let year = 2027; year < 2027 + years; year++) {
    ({ world: current, rng } = developCars(current, year, rng));
    seasons.push(current);
  }
  return seasons;
}

describe('isRegulationYear', () => {
  it('is every fifth season from 2031', () => {
    const years = Array.from({ length: 15 }, (_, i) => 2026 + i).filter((y) =>
      isRegulationYear(world, y),
    );

    expect(years).toEqual([2031, 2036]);
  });
});

describe('developCars', () => {
  const { development } = world.balance;
  /** The seed world with no random changes, so only catching up moves the cars. */
  const withoutSwings: World = {
    ...world,
    balance: {
      ...world.balance,
      development: { ...development, yearlySwing: 0, regulationSwing: 0 },
    },
  };
  const spread = (w: World) => standardDeviation(ratings(w));

  it('is deterministic for a seed and changes only car ratings', () => {
    const a = developCars(world, 2027, createRng(7));
    const b = developCars(world, 2027, createRng(7));

    expect(a).toEqual(b);
    expect(ratings(a.world)).not.toEqual(ratings(world));
    const withoutRating = (w: World) => w.teams.map((t) => ({ ...t, carRating: 0 }));
    expect(withoutRating(a.world)).toEqual(withoutRating(world));
    expect(a.world.drivers).toBe(world.drivers);
  });

  it('keeps whole ratings within range, below a perfect car', () => {
    for (const season of decades(1, 50)) {
      for (const rating of ratings(season)) {
        expect(Number.isInteger(rating)).toBe(true);
        expect(rating).toBeGreaterThanOrEqual(development.minCarRating);
        expect(rating).toBeLessThanOrEqual(MAX_RATING);
      }
    }
  });

  it('starts every new set of regulations at or below its lower cap', () => {
    let resetsAtTheCap = 0;
    for (let seed = 0; seed < 100; seed++) {
      decades(seed, 15).forEach((season, index) => {
        if (!isRegulationYear(world, 2027 + index)) return;
        const best = Math.max(...ratings(season));
        expect(best).toBeLessThanOrEqual(development.newRegulationsMaxRating);
        if (best === development.newRegulationsMaxRating) resetsAtTheCap++;
      });
    }

    expect(resetsAtTheCap).toBeGreaterThan(0);
  });

  it('improves every car in an ordinary winter, worse cars the most', () => {
    const before = ratings(world);
    const after = ratings(developCars(withoutSwings, 2027, createRng(1)).world);

    expect(after).toEqual(
      before.map((rating) => Math.round(closeGap(rating, MAX_RATING, development.catchUpRate))),
    );
    const gains = after.map((rating, index) => rating - (before[index] ?? 0));
    const fastestCarGain = gains[before.indexOf(Math.max(...before))] ?? 0;
    const slowestCarGain = gains[before.indexOf(Math.min(...before))] ?? 0;
    expect(fastestCarGain).toBeGreaterThan(0);
    expect(slowestCarGain).toBeGreaterThan(fastestCarGain * 2);
  });

  it('tightens the field by the catch-up rate every ordinary winter', () => {
    /* Every car's gap to the top shrinks by the same share, so the spread does too. */
    let developed = withoutSwings;
    for (let year = 2027; year <= 2030; year++) {
      developed = developCars(developed, year, createRng(1)).world;
    }
    const expectedSpread = spread(world) * (1 - development.catchUpRate) ** 4;

    expect(Math.abs(spread(developed) - expectedSpread)).toBeLessThan(0.3);
  });

  it('leaves the slowest car around 78 by the last year of a set, on average', () => {
    const slowestIn2035 = Array.from({ length: 200 }, (_, seed) => {
      const lastYearOfSecondSet = decades(seed, 2035 - 2027 + 1).at(-1) ?? world;
      return Math.min(...ratings(lastYearOfSecondSet));
    });

    expect(mean(slowestIn2035)).toBeGreaterThan(76.5);
    expect(mean(slowestIn2035)).toBeLessThan(79.5);
  });

  it('resets the field to its configured average and spread under new regulations', () => {
    const fieldTotal = Math.round(development.newRegulationsAverage * world.teams.length);
    let resetsChecked = 0;
    for (let seed = 0; seed < 200; seed++) {
      const regulationYears = decades(seed, 15).filter((_, index) =>
        isRegulationYear(world, 2027 + index),
      );
      expect(regulationYears).toHaveLength(3);
      for (const season of regulationYears) {
        /* A car pushed past a rating limit is trimmed, which moves both; those resets are skipped. */
        const atLimit = ratings(season).some(
          (rating) =>
            rating === development.minCarRating || rating === development.newRegulationsMaxRating,
        );
        if (atLimit) continue;
        resetsChecked++;
        expect(mean(ratings(season))).toBeCloseTo(fieldTotal / world.teams.length, 9);
        expect(spread(season)).toBeCloseTo(development.newRegulationsSpread, 0);
      }
    }
    expect(resetsChecked).toBeGreaterThan(50);
  });

  it('shuffles the order much more before new regulations', () => {
    const pairsSwapped = (year: number) => {
      let swapped = 0;
      let pairs = 0;
      for (let seed = 0; seed < 100; seed++) {
        const before = ratings(world);
        const after = ratings(developCars(world, year, createRng(seed)).world);
        for (let a = 0; a < before.length; a++) {
          for (let b = a + 1; b < before.length; b++) {
            const orderBefore = Math.sign((before[a] ?? 0) - (before[b] ?? 0));
            const orderAfter = Math.sign((after[a] ?? 0) - (after[b] ?? 0));
            if (orderBefore !== 0 && orderAfter === -orderBefore) swapped++;
            pairs++;
          }
        }
      }
      return swapped / pairs;
    };

    expect(pairsSwapped(2031)).toBeGreaterThan(pairsSwapped(2027) * 2);
  });

  it('mostly keeps the order from one ordinary winter to the next', () => {
    const order = (w: World) =>
      [...w.teams].sort((a, b) => b.carRating - a.carRating).map((t) => t.id);
    let topFourKept = 0;
    for (let seed = 0; seed < 100; seed++) {
      const next = developCars(world, 2027, createRng(seed)).world;
      const before = new Set(order(world).slice(0, 4));
      topFourKept += order(next)
        .slice(0, 4)
        .filter((id) => before.has(id)).length;
    }

    expect(topFourKept / 400).toBeGreaterThan(0.8);
  });
});
