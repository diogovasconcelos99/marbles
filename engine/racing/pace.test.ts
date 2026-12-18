import { describe, expect, it } from 'vitest';
import { createSeason, type Season } from '../season';
import { createRng } from '../shared';
import { fakeWorld } from '../testing/fakeWorld';
import type { World } from '../world';
import { carAndDriverPace } from './pace';

const world = fakeWorld;
const noForm: Season['form'] = { drivers: {} };

/*
 * Two cars with fixed ratings, so retuning the seed data cannot break these tests. The star is
 * quicker over a race, the average driver over one lap.
 */
const duelWorld = (balance: Partial<World['balance']> = {}): World => ({
  ...world,
  teams: [
    { id: 'fast-car', name: 'Fast car', carRating: 90, reliability: 1 },
    { id: 'slow-car', name: 'Slow car', carRating: 70, reliability: 1 },
  ],
  drivers: [
    {
      id: 'average',
      name: 'Average',
      nationality: 'United Kingdom',
      birthYear: 2000,
      debutYear: 2020,
      racePace: 60,
      qualifyingPace: 95,
    },
    {
      id: 'star',
      name: 'Star',
      nationality: 'United Kingdom',
      birthYear: 2000,
      debutYear: 2020,
      racePace: 90,
      qualifyingPace: 60,
    },
  ],
  entries: [
    { driverId: 'average', teamId: 'fast-car', contractUntil: 2026 },
    { driverId: 'star', teamId: 'slow-car', contractUntil: 2026 },
  ],
  balance: {
    ...world.balance,
    raceNoise: 0,
    qualifyingNoise: 0,
    seasonForm: 0,
    ...balance,
  },
});

describe('carAndDriverPace', () => {
  const duel = duelWorld();
  const { ratings } = createSeason(duel, 2026, createRng(1)).season;
  const [average] = duel.entries;
  if (!average) throw new Error('No entries');

  it("uses the driver's pace for the session", () => {
    const { car, driver } = duel.balance.weights;
    const inputs = { form: noForm, ratings };

    expect(carAndDriverPace(duel.balance.weights, inputs, average, 'race')).toBeCloseTo(
      car * 90 + driver * 60,
    );
    expect(carAndDriverPace(duel.balance.weights, inputs, average, 'qualifying')).toBeCloseTo(
      car * 90 + driver * 95,
    );
  });

  it("adds the driver's season form to the driver's pace only", () => {
    const form = { drivers: { average: 2 } };
    const { car, driver } = duel.balance.weights;

    expect(carAndDriverPace(duel.balance.weights, { form, ratings }, average, 'race')).toBeCloseTo(
      car * 90 + driver * 62,
    );
  });

  it('refuses a car or driver without ratings instead of guessing', () => {
    const inputs = { form: noForm, ratings };
    const { weights } = duel.balance;

    expect(() =>
      carAndDriverPace(weights, inputs, { ...average, teamId: 'nobody' }, 'race'),
    ).toThrow(RangeError);
    expect(() =>
      carAndDriverPace(weights, inputs, { ...average, driverId: 'nobody' }, 'race'),
    ).toThrow(RangeError);
  });
});
