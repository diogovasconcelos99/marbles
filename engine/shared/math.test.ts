import { describe, expect, it } from 'vitest';
import {
  average,
  byId,
  clamp,
  closeGap,
  compareIds,
  integerPower,
  longestRun,
  longestRunAcross,
  portableExp,
  portablePow2,
  rankAmong,
  square,
  squaredRamp,
  standardDeviation,
  sum,
  sumBy,
  summariseRuns,
  wholeRoot,
} from './math';
import { createRng, nextFloat, nextInt, type Rng } from './rng';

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

  it('summarises where the runs of true sit', () => {
    expect(summariseRuns([true, true, false, true, true, true, false, true])).toEqual({
      atStart: 2,
      atEnd: 1,
      longest: 3,
      allTrue: false,
    });
    expect(summariseRuns([false, true])).toEqual({
      atStart: 0,
      atEnd: 1,
      longest: 1,
      allTrue: false,
    });
    expect(summariseRuns([true, true])).toEqual({
      atStart: 2,
      atEnd: 2,
      longest: 2,
      allTrue: true,
    });
    expect(summariseRuns([])).toEqual({ atStart: 0, atEnd: 0, longest: 0, allTrue: true });
  });

  it('joins runs across stretches, through empty and all-true ones', () => {
    const across = (...stretches: boolean[][]) => longestRunAcross(stretches.map(summariseRuns));

    expect(across([false, true], [], [true, true], [true, false])).toBe(4);
    expect(across([true], [false], [true])).toBe(1);
    expect(across([false, true, true, true, false], [true])).toBe(3);
    expect(across()).toBe(0);
  });

  it('joins runs exactly as longestRun over the stretches end to end', () => {
    let rng: Rng = createRng(84);
    const draw = (max: number) => {
      const next = nextInt(rng, 0, max);
      rng = next.rng;
      return next.value;
    };
    const flag = (chanceOfTrue: number) => {
      const next = nextFloat(rng);
      rng = next.rng;
      return next.value < chanceOfTrue;
    };

    for (let trial = 0; trial < 500; trial++) {
      const chanceOfTrue = [0.2, 0.5, 0.9, 1][trial % 4] ?? 0.5;
      const stretches = Array.from({ length: draw(8) }, () =>
        Array.from({ length: draw(6) }, () => flag(chanceOfTrue)),
      );

      expect(longestRunAcross(stretches.map(summariseRuns))).toBe(longestRun(stretches.flat()));
    }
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

describe('square', () => {
  it('multiplies a number by itself', () => {
    expect(square(3)).toBe(9);
    expect(square(-0.5)).toBe(0.25);
  });
});

describe('portableExp', () => {
  it('stays within 1e-15 of Math.exp over the range the engine uses and beyond', () => {
    for (let x = -50; x <= 50; x += 0.0137) {
      expect(Math.abs(portableExp(x) / Math.exp(x) - 1)).toBeLessThan(1e-15);
    }
  });

  it('is exact where e^x is known exactly', () => {
    expect(portableExp(0)).toBe(1);
    expect(portableExp(-0)).toBe(1);
  });

  it('gives 0 far below and Infinity far above the range of doubles', () => {
    expect(portableExp(-1000)).toBe(0);
    expect(portableExp(1000)).toBe(Infinity);
    expect(portableExp(-Infinity)).toBe(0);
    expect(portableExp(Infinity)).toBe(Infinity);
    expect(portableExp(NaN)).toBeNaN();
  });
});

describe('portablePow2', () => {
  it('stays within 1e-15 of 2 ** y', () => {
    for (let y = -20; y <= 20; y += 0.0071) {
      expect(Math.abs(portablePow2(y) / 2 ** y - 1)).toBeLessThan(1e-15);
    }
  });

  it('halves for each step below 0 and doubles for each step above', () => {
    expect(portablePow2(-1)).toBeCloseTo(0.5, 15);
    expect(portablePow2(3)).toBeCloseTo(8, 14);
  });

  it('gives 0 far below and Infinity far above the range of doubles, without looping', () => {
    expect(portablePow2(-1e9)).toBe(0);
    expect(portablePow2(1e9)).toBe(Infinity);
    expect(portablePow2(NaN)).toBeNaN();
  });
});

describe('integerPower', () => {
  it('multiplies by the base for each step above 0 and divides by it for each step below', () => {
    expect(integerPower(1.5, 2)).toBe(1.5 * 1.5);
    expect(integerPower(1.5, -2)).toBe(1 / 1.5 / 1.5);
    expect(integerPower(3, 1)).toBe(3);
  });

  it('is 1 at exponent 0, whatever the base', () => {
    expect(integerPower(7, 0)).toBe(1);
    expect(integerPower(0, 0)).toBe(1);
  });

  it('gives exact powers of two', () => {
    expect(integerPower(2, 10)).toBe(1024);
    expect(integerPower(2, -3)).toBe(0.125);
  });

  it('throws for an exponent that is not a whole number', () => {
    expect(() => integerPower(2, 0.5)).toThrow(RangeError);
    expect(() => integerPower(2, NaN)).toThrow(RangeError);
  });
});

describe('wholeRoot', () => {
  it('undoes integerPower', () => {
    expect(wholeRoot(1024, 10)).toBe(2);
    expect(wholeRoot(0.25, 2)).toBe(0.5);
    expect(integerPower(wholeRoot(0.48, 57), 57)).toBeCloseTo(0.48, 12);
  });

  it('is within a rounding of the exact root', () => {
    for (const [value, degree] of [
      [0.91, 53],
      [0.61, 78],
      [7, 3],
      [123456, 4],
    ] as const) {
      expect(wholeRoot(value, degree)).toBeCloseTo(value ** (1 / degree), 14);
    }
  });

  it('keeps 0, 1 and any value at degree 1', () => {
    expect(wholeRoot(0, 5)).toBe(0);
    expect(wholeRoot(1, 57)).toBe(1);
    expect(wholeRoot(0.3, 1)).toBe(0.3);
  });

  it('throws for a negative value or a degree that is not a whole number from 1', () => {
    expect(() => wholeRoot(-1, 3)).toThrow(RangeError);
    expect(() => wholeRoot(NaN, 3)).toThrow(RangeError);
    expect(() => wholeRoot(2, 0)).toThrow(RangeError);
    expect(() => wholeRoot(2, 1.5)).toThrow(RangeError);
  });
});

describe('byId', () => {
  const items = [
    { id: 'a', value: 1 },
    { id: 'b', value: 2 },
    { id: 'a', value: 3 },
  ];

  it('finds the item with the id, the first one when two share it, as find does', () => {
    expect(byId(items, 'b')).toBe(items[1]);
    expect(byId(items, 'a')).toBe(items[0]);
  });

  it('is undefined for an id that is not there', () => {
    expect(byId(items, 'z')).toBeUndefined();
    expect(byId([], 'a')).toBeUndefined();
  });

  it('indexes each list on its own, so a new list is never answered from an old one', () => {
    const first = [{ id: 'a', value: 1 }];
    const replaced = [{ id: 'a', value: 2 }];

    expect(byId(first, 'a')?.value).toBe(1);
    expect(byId(replaced, 'a')?.value).toBe(2);
  });
});
