import { describe, expect, it } from 'vitest';
import { teamSchema } from './schema';

describe('team schema', () => {
  it('rejects an id that every object already has, like constructor', () => {
    const team = { id: 'red', name: 'Red', carRating: 80, reliability: 0.9 };
    expect(teamSchema.safeParse(team).success).toBe(true);
    for (const reservedId of ['constructor', '__proto__']) {
      expect(teamSchema.safeParse({ ...team, id: reservedId }).success, reservedId).toBe(false);
    }
  });

  it('accepts a car rating with decimals and rejects one out of range', () => {
    const team = { id: 'red', name: 'Red', carRating: 80.5, reliability: 0.9 };
    expect(teamSchema.safeParse(team).success).toBe(true);
    expect(teamSchema.safeParse({ ...team, carRating: 99.1 }).success).toBe(false);
    expect(teamSchema.safeParse({ ...team, carRating: -0.1 }).success).toBe(false);
  });

  it('rejects a reliability above 1', () => {
    const team = { id: 'red', name: 'Red', carRating: 80, reliability: 1.1 };
    expect(teamSchema.safeParse(team).success).toBe(false);
  });
});
