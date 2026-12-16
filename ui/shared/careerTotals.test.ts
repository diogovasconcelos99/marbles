import { describe, expect, it } from 'vitest';
import { fakeDriverStats } from '../testing/fakeStats';
import { careerTotalsOf } from './careerTotals';

describe('careerTotalsOf', () => {
  it("takes the six career totals from a driver's stats, and nothing else", () => {
    const stats = fakeDriverStats('ana', {
      seasons: 3,
      starts: 60,
      wins: 7,
      podiums: 15,
      poles: 5,
      titles: 1,
      points: 600,
      dnfs: 4,
    });

    expect(careerTotalsOf(stats)).toEqual({
      seasons: 3,
      starts: 60,
      wins: 7,
      podiums: 15,
      poles: 5,
      titles: 1,
    });
  });
});
