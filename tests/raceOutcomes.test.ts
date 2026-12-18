import { describe, expect, it } from 'vitest';
import { loadSeedWorld } from '../engine';
import type { CarState, RaceState } from '../engine/racing';
import { onTrackPasses, raceOutcomes } from '../scripts/raceOutcomes';

/* A car known only by its id, with the stops it has made and whether it has broken down. */
const car = (id: string, stops = 0, retiredOnLap: number | null = null): CarState => ({
  entry: { driverId: id, teamId: `team-${id}` },
  gridSlot: 0,
  racePace: 80,
  failureChancePerLap: 0,
  raceTimeInSeconds: 0,
  startingCompound: 'medium',
  tyreAge: 0,
  stopsMade: Array.from({ length: stops }, () => ({ lap: 1, compound: 'hard' as const })),
  plannedStops: [],
  retiredOnLap,
});

/* A race state holding these cars in this order, with nothing else that matters here. */
const raceOf = (...cars: CarState[]): RaceState => ({
  circuit: {
    id: 'test-ring',
    name: 'Test Ring',
    country: 'Nowhere',
    laps: 10,
    pitLossInSeconds: 20,
    tyreStress: 3,
  },
  seed: 1,
  lapsCompleted: 0,
  cars,
});

describe('onTrackPasses', () => {
  it('counts each pair of cars that swapped places on track', () => {
    expect(
      onTrackPasses(raceOf(car('a'), car('b'), car('c')), raceOf(car('a'), car('b'), car('c'))),
    ).toBe(0);
    expect(
      onTrackPasses(raceOf(car('a'), car('b'), car('c')), raceOf(car('b'), car('a'), car('c'))),
    ).toBe(1);
    /* c passes both cars ahead of it. */
    expect(
      onTrackPasses(raceOf(car('a'), car('b'), car('c')), raceOf(car('c'), car('a'), car('b'))),
    ).toBe(2);
  });

  it('counts no pass for places gained when a car ahead pits or breaks down', () => {
    const before = raceOf(car('a'), car('b'), car('c'));

    expect(onTrackPasses(before, raceOf(car('b'), car('c'), car('a', 1)))).toBe(0);
    expect(onTrackPasses(before, raceOf(car('b'), car('c'), car('a', 0, 1)))).toBe(0);
  });

  it('counts passes between the other cars on a lap when one car pits', () => {
    expect(
      onTrackPasses(raceOf(car('a'), car('b'), car('c')), raceOf(car('c'), car('b'), car('a', 1))),
    ).toBe(1);
  });
});

describe('raceOutcomes', () => {
  it('reports shares and averages over every race of the seasons', () => {
    const world = loadSeedWorld();
    const outcomes = raceOutcomes(world, 2, 1);

    expect(outcomes.races).toBe(2 * world.circuits.length);
    expect(outcomes.poleWinShare).toBeGreaterThan(0);
    expect(outcomes.frontRowWinShare).toBeGreaterThanOrEqual(outcomes.poleWinShare);
    expect(outcomes.frontRowWinShare).toBeLessThanOrEqual(1);
    expect(outcomes.notClassifiedShare).toBeGreaterThan(0);
    expect(outcomes.notClassifiedShare).toBeLessThan(1);
    expect(outcomes.averagePlacesMoved).toBeGreaterThan(0);
    expect(outcomes.overtakesPerRace).toBeGreaterThan(0);
    expect(outcomes.overtakesPerRaceWithLapOne).toBeGreaterThanOrEqual(outcomes.overtakesPerRace);
  });
});
