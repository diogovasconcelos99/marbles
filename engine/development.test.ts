import { describe, expect, it } from 'vitest';
import { developCars, isRegulationYear } from './development';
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
  it('is deterministic for a seed and changes only car ratings', () => {
    const a = developCars(world, 2027, createRng(7));
    const b = developCars(world, 2027, createRng(7));

    expect(a).toEqual(b);
    expect(ratings(a.world)).not.toEqual(ratings(world));
    const withoutRating = (w: World) => w.teams.map((t) => ({ ...t, carRating: 0 }));
    expect(withoutRating(a.world)).toEqual(withoutRating(world));
    expect(a.world.drivers).toBe(world.drivers);
  });

  it('keeps whole ratings within the configured range', () => {
    const { minCarRating, maxCarRating } = world.balance.development;
    for (const season of decades(1, 50)) {
      for (const rating of ratings(season)) {
        expect(Number.isInteger(rating)).toBe(true);
        expect(rating).toBeGreaterThanOrEqual(minCarRating);
        expect(rating).toBeLessThanOrEqual(maxCarRating);
      }
    }
  });

  it('holds the field average exactly and its spread at carSpread, for decades', () => {
    const spread = (values: readonly number[]) =>
      Math.sqrt(mean(values.map((v) => (v - mean(values)) ** 2)));
    for (const season of decades(2, 100)) {
      expect(mean(ratings(season))).toBeCloseTo(mean(ratings(world)), 9);
      expect(spread(ratings(season))).toBeCloseTo(world.balance.development.carSpread, 0);
    }
  });

  it('moves cars a little in an ordinary winter and more before new regulations', () => {
    const change = (year: number) => {
      let total = 0;
      for (let seed = 0; seed < 200; seed++) {
        const developed = developCars(world, year, createRng(seed)).world;
        total += mean(ratings(developed).map((r, i) => Math.abs(r - (ratings(world)[i] ?? 0))));
      }
      return total / 200;
    };

    const ordinary = change(2027);
    const regulation = change(2031);
    expect(ordinary).toBeGreaterThan(0.5);
    expect(ordinary).toBeLessThan(2);
    expect(regulation).toBeGreaterThan(ordinary * 2);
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
