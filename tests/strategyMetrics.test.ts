import { describe, expect, it } from 'vitest';
import { loadSeedWorld } from '../engine';
import type { RaceResult } from '../engine/racing';
import {
  gridBandOf,
  informedGainInPlaces,
  stopsByCircuit,
  strategyGains,
  strategyMetrics,
  totalStops,
  type CarRaceSample,
} from '../scripts/strategyMetrics';
import { LONG_TEST_TIMEOUT_MS } from './timeouts';

/* A car race at the test ring from grid slot 0 in the first season, unless the test says otherwise. */
const sample = (
  teamPlanFinish: number,
  optionFinishes: number[],
  overrides: Partial<CarRaceSample> = {},
): CarRaceSample => ({
  seasonIndex: 0,
  circuitId: 'test-ring',
  gridSlot: 0,
  teamPlanFinish,
  optionFinishes,
  ...overrides,
});

/* A result at a circuit whose classified cars raced these strategy codes, then one retired car. */
const resultAt = (circuitId: string, codes: string[]): RaceResult => {
  const entries = codes.map((_, index) => ({ driverId: `d${index}`, teamId: `t${index}` }));
  const retired = { driverId: 'out', teamId: 'tout' };
  return {
    circuitId,
    grid: [...entries, retired],
    classified: entries,
    retired: [retired],
    qualifyingFailures: [],
    details: {
      strategyCodes: [...codes, 'S9S9S9M'],
      retiredOnLaps: [12],
      gapsToLeaderInSeconds: codes.map((_, index) => index),
    },
  };
};

describe('gridBandOf', () => {
  it('puts grid slots in bands of four from pole, and P17 and behind together', () => {
    expect(gridBandOf(0).label).toBe('P1-4');
    expect(gridBandOf(3).label).toBe('P1-4');
    expect(gridBandOf(4).label).toBe('P5-8');
    expect(gridBandOf(11).label).toBe('P9-12');
    expect(gridBandOf(15).label).toBe('P13-16');
    expect(gridBandOf(16).label).toBe('P17-22');
    expect(gridBandOf(30).label).toBe('P17-22');
  });
});

describe('strategyGains', () => {
  it('compares the best, the worst and the first option with the team plan', () => {
    /* Team plan 5th; the options finish 4th, 3rd and 8th. Then team plan 2nd; options 2nd and 4th. */
    const gains = strategyGains([sample(4, [3, 2, 7]), sample(1, [1, 3])]);

    expect(gains.carRaces).toBe(2);
    expect(gains.spreadInPlaces).toBe((5 + 2) / 2);
    expect(gains.bestGainInPlaces).toBe((2 + 0) / 2);
    expect(gains.worstGainInPlaces).toBe((-3 + -2) / 2);
    expect(gains.topOptionGainInPlaces).toBe((1 + 0) / 2);
    expect(gains.teamPlanBestShare).toBe(1 / 2);
    expect(gains.someOptionGainsAPlaceShare).toBe(1 / 2);
    expect(gains.someOptionGainsThreePlacesShare).toBe(0);
  });

  it('counts three places gained', () => {
    expect(strategyGains([sample(5, [2, 6])]).someOptionGainsThreePlacesShare).toBe(1);
  });

  it('gives zeros and no informed gain for no car races', () => {
    const gains = strategyGains([]);

    expect(gains.carRaces).toBe(0);
    expect(gains.bestGainInPlaces).toBe(0);
    expect(gains.informedGainInPlaces).toBeNull();
  });
});

describe('informedGainInPlaces', () => {
  it('picks the option that gained most in the even seasons and scores it in the odd ones', () => {
    const gain = informedGainInPlaces([
      /* Even seasons: the second option gains 2 places, the first 1. */
      sample(5, [4, 3]),
      sample(5, [4, 3], { seasonIndex: 2 }),
      /* Odd season: the second option, picked, gains 1 place; the first would have lost 2. */
      sample(5, [7, 4], { seasonIndex: 1 }),
    ]);

    expect(gain).toBe(1);
  });

  it('picks for each circuit and grid band apart', () => {
    const gain = informedGainInPlaces([
      sample(5, [4, 6]),
      sample(5, [6, 4], { gridSlot: 8 }),
      sample(5, [4, 6], { seasonIndex: 1 }),
      sample(5, [6, 4], { seasonIndex: 1, gridSlot: 8 }),
      sample(5, [6, 4], { seasonIndex: 1, circuitId: 'other-ring' }),
    ]);

    /* +1, +1, and the first option, -1, where the even seasons had no car race. */
    expect(gain).toBe(1 / 3);
  });

  it('keeps the earlier option on a tie', () => {
    expect(informedGainInPlaces([sample(5, [4, 4]), sample(5, [6, 3], { seasonIndex: 1 })])).toBe(
      -1,
    );
  });

  it('gives null without an odd season', () => {
    expect(informedGainInPlaces([sample(5, [4, 3])])).toBeNull();
  });
});

describe('stopsByCircuit', () => {
  it("counts the classified cars' stops and most raced compounds by circuit, in race order", () => {
    const stops = stopsByCircuit([
      resultAt('test-ring', ['S20M', 'S20M', 'M20H', 'S10M20M']),
      resultAt('other-ring', ['S5M10M15H']),
      resultAt('test-ring', ['M20H']),
    ]);

    expect(stops).toEqual([
      {
        circuitId: 'test-ring',
        cars: 5,
        oneStop: 4,
        twoStops: 1,
        threeOrMoreStops: 0,
        mostRacedCompounds: 'SM',
        mostRacedCars: 2,
      },
      {
        circuitId: 'other-ring',
        cars: 1,
        oneStop: 0,
        twoStops: 0,
        threeOrMoreStops: 1,
        mostRacedCompounds: 'SMMH',
        mostRacedCars: 1,
      },
    ]);
  });

  it('leaves out results without details', () => {
    const withoutDetails: RaceResult = { ...resultAt('test-ring', ['S20M']), details: undefined };

    expect(stopsByCircuit([withoutDetails])).toEqual([]);
  });

  it('adds up the counts of every circuit', () => {
    expect(
      totalStops([
        { cars: 3, oneStop: 1, twoStops: 1, threeOrMoreStops: 1 },
        { cars: 2, oneStop: 2, twoStops: 0, threeOrMoreStops: 0 },
      ]),
    ).toEqual({ cars: 5, oneStop: 3, twoStops: 1, threeOrMoreStops: 1 });
  });
});

describe('strategyMetrics', () => {
  it(
    'races every classified car on every option of the seed world',
    { timeout: LONG_TEST_TIMEOUT_MS },
    () => {
      const world = loadSeedWorld();
      const metrics = strategyMetrics(world, 2, 1);

      expect(metrics.races).toBe(2 * world.circuits.length);
      expect(metrics.byGridBand.reduce((cars, { gains }) => cars + gains.carRaces, 0)).toBe(
        metrics.all.carRaces,
      );
      expect(metrics.all.carRaces).toBe(
        metrics.stopsByCircuit.reduce((cars, stops) => cars + stops.cars, 0),
      );
      expect(metrics.all.bestGainInPlaces).toBeGreaterThan(0);
      expect(metrics.all.worstGainInPlaces).toBeLessThan(0);
      expect(metrics.all.informedGainInPlaces).not.toBeNull();
      expect(metrics.stopsByCircuit.map((stops) => stops.circuitId)).toEqual(
        world.circuits.map((circuit) => circuit.id),
      );
    },
  );
});
