import { describe, expect, it } from 'vitest';
import {
  average,
  clamp,
  closeGap,
  compareIds,
  longestRun,
  rankAmong,
  squaredRamp,
  standardDeviation,
  sum,
  sumBy,
} from './math';

describe('math helpers', () => {
  it('sums values and values of items', () => {
    expect(sum([1, 2, 3.5])).toBe(6.5);
    expect(sum([])).toBe(0);
    expect(sumBy([{ n: 2 }, { n: 5 }], (item) => item.n)).toBe(7);
  });

  it('averages, NaN for nothing', () => {
    expect(average([2, 4, 9])).toBe(5);
    expect(average([])).toBeNaN();
  });

  it('gives the population standard deviation', () => {
    expect(standardDeviation([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2);
    expect(standardDeviation([3, 3, 3])).toBe(0);
  });

  it('moves a value part of the way to a target, further when it starts further away', () => {
    expect(closeGap(80, 100, 0.25)).toBe(85);
    expect(closeGap(60, 100, 0.25)).toBe(70);
    expect(closeGap(80, 100, 0)).toBe(80);
    expect(closeGap(80, 100, 1)).toBe(100);
  });

  it('finds the longest run of true', () => {
    expect(longestRun([true, false, true, true, true, false, true])).toBe(3);
    expect(longestRun([false, false])).toBe(0);
    expect(longestRun([])).toBe(0);
  });

  it('orders ids by code unit', () => {
    expect(['b', 'a-b', 'a', 'B'].sort(compareIds)).toEqual(['B', 'a', 'a-b', 'b']);
    expect(compareIds('x', 'x')).toBe(0);
  });
});

describe('squaredRamp', () => {
  it('is 0 at the start and the reference value at the reference, on either side', () => {
    expect(squaredRamp(33, 33, 49, 0.8)).toBe(0);
    expect(squaredRamp(49, 33, 49, 0.8)).toBe(0.8);
    expect(squaredRamp(41, 33, 49, 0.8)).toBe(0.2);
    expect(squaredRamp(18, 27, 18, 3.5)).toBe(3.5);
    expect(squaredRamp(57, 33, 49, 0.8)).toBeCloseTo(1.8, 12);
  });
});

describe('clamp', () => {
  it('keeps a value within the bounds, both included', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(10.5, 0, 10)).toBe(10);
    expect(clamp(10, 0, 10)).toBe(10);
  });
});

describe('rankAmong', () => {
  it('is 1 plus how many values are strictly higher', () => {
    expect(rankAmong(90, [80, 90, 85])).toBe(1);
    expect(rankAmong(85, [80, 90, 85])).toBe(2);
    expect(rankAmong(80, [80, 90, 85])).toBe(3);
  });

  it('gives equal values the same rank, skipping the ranks they share', () => {
    expect(rankAmong(87, [87, 87, 89, 80])).toBe(2);
    expect(rankAmong(80, [87, 87, 89, 80])).toBe(4);
  });

  it('is 1 among no values, and takes any iterable', () => {
    expect(rankAmong(50, [])).toBe(1);
    expect(rankAmong(50, new Map([['a', 60]]).values())).toBe(2);
  });
});
