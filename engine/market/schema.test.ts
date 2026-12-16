import { describe, expect, it } from 'vitest';
import { seatSchema } from './schema';

const alice = { driverId: 'alice', teamId: 'red' };

describe('seat schema', () => {
  it('gives every seat a whole contract year', () => {
    expect(seatSchema.safeParse({ ...alice, contractUntil: 2027 }).success).toBe(true);
    expect(seatSchema.safeParse(alice).success).toBe(false);
    expect(seatSchema.safeParse({ ...alice, contractUntil: 2027.5 }).success).toBe(false);
  });
});
