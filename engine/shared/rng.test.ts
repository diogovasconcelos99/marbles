import { describe, expect, it } from 'vitest';
import {
  createRng,
  floatAtDraw,
  isUint32,
  nextFloat,
  nextInt,
  nextUint32,
  nextWeightedIndex,
  type Rng,
} from './rng';

function sequence(rng: Rng, length: number): number[] {
  const values: number[] = [];
  for (let i = 0; i < length; i++) {
    const draw = nextFloat(rng);
    values.push(draw.value);
    rng = draw.rng;
  }
  return values;
}

describe('rng', () => {
  it('gives the same sequence for the same seed', () => {
    expect(sequence(createRng(42), 100)).toEqual(sequence(createRng(42), 100));
  });

  it('gives different sequences for different seeds', () => {
    expect(sequence(createRng(1), 10)).not.toEqual(sequence(createRng(2), 10));
  });

  // Pins the algorithm: a failure here means existing seeds would play out differently.
  it('matches the recorded sequence', () => {
    expect(sequence(createRng(42), 5)).toMatchInlineSnapshot(`
      [
        0.6011037519201636,
        0.44829055899754167,
        0.8524657934904099,
        0.6697340414393693,
        0.17481389874592423,
      ]
    `);
  });

  it('does not mutate its input', () => {
    const rng = Object.freeze(createRng(7));
    expect(nextFloat(rng)).toEqual(nextFloat(rng));
    expect(rng.state).toBe(7);
  });

  it('stays within [0, 1)', () => {
    for (const value of sequence(createRng(123), 10_000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('covers an integer range, excluding the upper bound', () => {
    const seen = new Set<number>();
    let rng = createRng(9);
    for (let i = 0; i < 1000; i++) {
      const draw = nextInt(rng, -2, 3);
      seen.add(draw.value);
      rng = draw.rng;
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2]);
  });

  it.each([-1, 1.5, 2 ** 32, Number.NaN])('rejects the seed %s', (seed) => {
    expect(() => createRng(seed)).toThrow(RangeError);
  });

  it('rejects an empty integer range', () => {
    expect(() => nextInt(createRng(1), 3, 3)).toThrow(RangeError);
  });
});

describe('floatAtDraw', () => {
  it('is the float nextFloat gives on that draw', () => {
    for (const seed of [0, 42, 0xffff_ffff]) {
      const values = sequence(createRng(seed), 50);
      expect(values.map((_, drawIndex) => floatAtDraw(seed, drawIndex))).toEqual(values);
    }
  });

  it('reaches far draws without the draws before them', () => {
    const values = sequence(createRng(7), 100_001);
    expect(floatAtDraw(7, 100_000)).toBe(values[100_000]);
  });

  it('throws for a seed or draw index out of range', () => {
    expect(() => floatAtDraw(-1, 0)).toThrow(RangeError);
    expect(() => floatAtDraw(1, -1)).toThrow(RangeError);
    expect(() => floatAtDraw(1, 0.5)).toThrow(RangeError);
  });
});

describe('nextUint32', () => {
  it('is the draw nextFloat gives, as a whole number below 2^32, and moves on by one draw', () => {
    for (const seed of [0, 42, 0xffff_ffff]) {
      const asInteger = nextUint32(createRng(seed));
      const asFloat = nextFloat(createRng(seed));

      expect(isUint32(asInteger.value)).toBe(true);
      expect(asInteger.value / 0x1_0000_0000).toBe(asFloat.value);
      expect(asInteger.rng).toEqual(asFloat.rng);
    }
  });
});

describe('nextWeightedIndex', () => {
  it('picks each index for its share of the uniform range, from one draw', () => {
    for (let seed = 0; seed < 50; seed++) {
      const rng = createRng(seed);
      const uniform = nextFloat(rng);
      const expected = uniform.value < 0.25 ? 0 : uniform.value < 0.75 ? 1 : 2;

      expect(nextWeightedIndex(rng, [1, 2, 1])).toEqual({ value: expected, rng: uniform.rng });
    }
  });

  it.each([[[]], [[1, 0]], [[1, -1]]])('refuses the weights %j', (weights) => {
    expect(() => nextWeightedIndex(createRng(1), weights)).toThrow(RangeError);
  });
});
