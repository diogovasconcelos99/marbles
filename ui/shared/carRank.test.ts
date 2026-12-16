import { beforeEach, describe, expect, it, vi } from 'vitest';
import { rankAmong } from '../../engine';
import { pastSeason } from '../testing/fakeCareer';
import { carRankIn } from './carRank';

vi.mock('../../engine');

beforeEach(() => {
  vi.mocked(rankAmong).mockReturnValue(7);
});

describe('carRankIn', () => {
  it("ranks the rating among the season's car ratings", () => {
    expect(carRankIn(pastSeason, 85)).toBe(7);
    expect(rankAmong).toHaveBeenCalledExactlyOnceWith(85, [90, 80]);
  });

  it('ranks among no cars without a season', () => {
    carRankIn(undefined, 85);

    expect(rankAmong).toHaveBeenCalledExactlyOnceWith(85, []);
  });
});
