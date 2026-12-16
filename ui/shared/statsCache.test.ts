import { beforeEach, describe, expect, it, vi } from 'vitest';
import { careerSeasons, careerStats } from '../../engine';
import { currentSeason, fakeCareer, pastSeason } from '../testing/fakeCareer';
import { fakeCareerStats, fakeDriverStats } from '../testing/fakeStats';
import { statsOf } from './statsCache';

vi.mock('../../engine');

beforeEach(() => {
  vi.mocked(careerSeasons).mockReturnValue([pastSeason, currentSeason]);
});

describe('statsOf', () => {
  it('asks the engine for stats over every season of the career, with its points system', () => {
    const career = fakeCareer();
    const stats = fakeCareerStats({ drivers: [fakeDriverStats('ana')] });
    vi.mocked(careerStats).mockReturnValue(stats);

    expect(statsOf(career)).toBe(stats);
    expect(careerSeasons).toHaveBeenCalledWith(career);
    expect(careerStats).toHaveBeenCalledWith([pastSeason, currentSeason], career.world.points);
  });

  it('computes the stats of one career object once', () => {
    const career = fakeCareer();
    const stats = fakeCareerStats({});
    vi.mocked(careerStats).mockReturnValue(stats);

    expect(statsOf(career)).toBe(stats);
    expect(statsOf(career)).toBe(stats);
    expect(careerStats).toHaveBeenCalledTimes(1);
  });

  it('computes them again for a new career object, as every change to a career makes one', () => {
    const career = fakeCareer();
    const before = fakeCareerStats({});
    const after = fakeCareerStats({ drivers: [fakeDriverStats('ana')] });
    vi.mocked(careerStats).mockReturnValueOnce(before).mockReturnValueOnce(after);

    expect(statsOf(career)).toBe(before);
    expect(statsOf({ ...career })).toBe(after);
    expect(careerStats).toHaveBeenCalledTimes(2);
  });
});
