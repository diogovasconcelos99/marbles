import { describe, expect, it } from 'vitest';
import { raceResultSchema, type RaceDetails, type RaceResult } from './schema';

const ana = { driverId: 'ana', teamId: 'red' };
const bea = { driverId: 'bea', teamId: 'blue' };
const carl = { driverId: 'carl', teamId: 'red' };

/* Ana wins from Bea, and Carl breaks down on lap 12. */
const result: RaceResult = {
  circuitId: 'north-ring',
  grid: [ana, bea, carl],
  classified: [ana, bea],
  retired: [carl],
};
const details: RaceDetails = {
  strategyCodes: ['M30H', 'S20M', 'S'],
  retiredOnLaps: [12],
  gapsToLeaderInSeconds: [0, 4.5],
};

describe('race result schema', () => {
  it('accepts a result without details, as recorded before they were kept', () => {
    expect(raceResultSchema.safeParse(result).success).toBe(true);
  });

  it('accepts details that list every car of the result', () => {
    expect(raceResultSchema.safeParse({ ...result, details }).success).toBe(true);
  });

  it.each([
    ['a strategy code missing', { ...details, strategyCodes: ['M30H', 'S20M'] }],
    ['a retirement lap too many', { ...details, retiredOnLaps: [12, 3] }],
    ['a gap missing', { ...details, gapsToLeaderInSeconds: [0] }],
  ])('rejects details with %s', (_, wrong) => {
    expect(
      raceResultSchema.safeParse({ ...result, details: wrong }).error?.issues[0]?.message,
    ).toBe('The details must list every car of the result, in its order');
  });

  it('rejects a strategy code it cannot read', () => {
    const wrong = { ...details, strategyCodes: ['M30H', 'S20M', 'soft'] };

    expect(raceResultSchema.safeParse({ ...result, details: wrong }).success).toBe(false);
  });
});
