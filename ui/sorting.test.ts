import { describe, expect, it } from 'vitest';
import { compareNames } from './sorting';

describe('compareNames', () => {
  it('sorts names alphabetically, with accented names next to their plain spelling', () => {
    expect(['Zhou', 'Álvaro', 'Bea', 'Alvaro', 'Ana'].sort(compareNames)).toEqual([
      'Alvaro',
      'Álvaro',
      'Ana',
      'Bea',
      'Zhou',
    ]);
  });

  it('is 0 only for the same name', () => {
    expect(compareNames('Ana', 'Ana')).toBe(0);
    expect(compareNames('Ana', 'Bea')).toBeLessThan(0);
    expect(compareNames('Bea', 'Ana')).toBeGreaterThan(0);
  });
});
