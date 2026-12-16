import { describe, expect, it } from 'vitest';
import type { Season } from '../season';
import { fakeWorld } from '../testing/fakeWorld';
import { careerSeason, careerSeasons, careerStartYear, type Career } from './career';

/* Only the years and the order of the seasons matter to these lookups. */
const seasonOf = (year: number) => ({ year }) as Season;
const careerIn = (season: Season, history: readonly Season[] = []): Career => ({
  playerDriverId: 'ana-alves',
  world: fakeWorld,
  season,
  history,
});

describe('career lookups', () => {
  const career = careerIn(seasonOf(2028), [seasonOf(2026), seasonOf(2027)]);

  it('lists the past seasons, then the current one', () => {
    expect(careerSeasons(career).map((s) => s.year)).toEqual([2026, 2027, 2028]);
  });

  it('finds a season by year, past or current, and nothing for any other year', () => {
    expect(careerSeason(career, 2027)).toBe(career.history[1]);
    expect(careerSeason(career, 2028)).toBe(career.season);
    expect(careerSeason(career, 2025)).toBeUndefined();
  });

  it('starts with the oldest season, or the current one in the first year', () => {
    expect(careerStartYear(career)).toBe(2026);
    expect(careerStartYear(careerIn(seasonOf(2030)))).toBe(2030);
  });
});
