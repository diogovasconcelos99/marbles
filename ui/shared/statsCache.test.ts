import { describe, expect, it, vi } from 'vitest';
import { runningCareerStats } from '../../engine';
import { fakeCareer } from '../testing/fakeCareer';
import { fakeCareerStats, fakeDriverStats } from '../testing/fakeStats';
import { statsOf } from './statsCache';

vi.mock('../../engine');

describe('statsOf', () => {
  it('asks the engine for stats over the history and current season, with the points system', () => {
    const career = fakeCareer();
    const stats = fakeCareerStats({ drivers: [fakeDriverStats('ana')] });
    vi.mocked(runningCareerStats).mockReturnValue(stats);

    expect(statsOf(career)).toBe(stats);
    expect(runningCareerStats).toHaveBeenCalledWith(
      career.history,
      career.season,
      career.world.points,
    );
  });

  it('computes the stats of one career object once', () => {
    const career = fakeCareer();
    const stats = fakeCareerStats({});
    vi.mocked(runningCareerStats).mockReturnValue(stats);

    expect(statsOf(career)).toBe(stats);
    expect(statsOf(career)).toBe(stats);
    expect(runningCareerStats).toHaveBeenCalledTimes(1);
  });

  it('computes them again for a new career object, as every change to a career makes one', () => {
    const career = fakeCareer();
    const before = fakeCareerStats({});
    const after = fakeCareerStats({ drivers: [fakeDriverStats('ana')] });
    vi.mocked(runningCareerStats).mockReturnValueOnce(before).mockReturnValueOnce(after);

    expect(statsOf(career)).toBe(before);
    expect(statsOf({ ...career })).toBe(after);
    expect(runningCareerStats).toHaveBeenCalledTimes(2);
  });
});
