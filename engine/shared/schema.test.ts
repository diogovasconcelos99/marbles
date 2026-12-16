import { describe, expect, it } from 'vitest';
import { clampRating, MAX_RATING, MIN_RATING } from './schema';

describe('shared schema', () => {
  it('keeps ratings within the rating range', () => {
    expect(clampRating(-3)).toBe(MIN_RATING);
    expect(clampRating(84.25)).toBe(84.25);
    expect(clampRating(104)).toBe(MAX_RATING);
  });
});
