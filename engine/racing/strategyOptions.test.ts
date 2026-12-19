import { describe, expect, it } from 'vitest';
import { fakeBalance } from '../testing/fakeWorld';
import type { RaceBalance } from './balance';
import { strategyProblems } from './raceState';
import type { Circuit, Entry, Strategy } from './schema';
import {
  aiStrategies,
  strategyOptions,
  strategyTimeBehindFastestInSeconds,
} from './strategyOptions';

/*
 * Round values set here, so retuning balance.json cannot break these tests. At tyre stress 3 the
 * wear multiplier is 1, so a lap at tyre age `a` adds to the reference lap 0.2a on softs,
 * 0.55 + 0.1a on mediums and 1.1 on hards, and no compound reaches its cliff. On the 10-lap test
 * circuit the quickest stints, worked out lap by lap, are:
 *  - soft and medium: 5 laps each, 2.0 s + 3.75 s of tyre time;
 *  - soft and hard: 6 soft laps (up to 1.0 s a lap) and 4 hard ones, 3.0 s + 4.4 s;
 *  - medium and hard: 6 medium laps (up to 1.05 s a lap) and 4 hard ones, 4.8 s + 4.4 s.
 * With a pit loss of 20 s, every two-stop plan is slower than all of them.
 */
const balance: RaceBalance = {
  ...fakeBalance,
  pitRules: { minimumDryCompounds: 2 },
  aiStrategy: { planWindowInSeconds: 0, maxStopLapShift: 0 },
  tyres: {
    referenceLapInSeconds: 90,
    pacePointInSeconds: 0.1,
    stressWearFactor: 2,
    compounds: {
      soft: {
        paceOffsetInSeconds: 0,
        wearInSecondsPerLap: 0.2,
        cliffLap: 100,
        dropOffInSecondsPerLap: 0,
      },
      medium: {
        paceOffsetInSeconds: 0.55,
        wearInSecondsPerLap: 0.1,
        cliffLap: 100,
        dropOffInSecondsPerLap: 0,
      },
      hard: {
        paceOffsetInSeconds: 1.1,
        wearInSecondsPerLap: 0,
        cliffLap: 100,
        dropOffInSecondsPerLap: 0,
      },
    },
  },
};

const circuit: Circuit = {
  id: 'test-ring',
  name: 'Test Ring',
  country: 'Nowhere',
  laps: 10,
  pitLossInSeconds: 20,
  tyreStress: 3,
};

const softThenMedium: Strategy = {
  startingCompound: 'soft',
  stops: [{ lap: 5, compound: 'medium' }],
};
const softThenHard: Strategy = { startingCompound: 'soft', stops: [{ lap: 6, compound: 'hard' }] };
const mediumThenHard: Strategy = {
  startingCompound: 'medium',
  stops: [{ lap: 6, compound: 'hard' }],
};

/* Cars a, b, c... on the grid in that order, each in its own team. */
const gridOf = (count: number): Entry[] =>
  Array.from({ length: count }, (_, i) => {
    const id = String.fromCharCode(97 + i);
    return { driverId: id, teamId: `team-${id}` };
  });

const withAiStrategy = (aiStrategy: RaceBalance['aiStrategy']): RaceBalance => ({
  ...balance,
  aiStrategy,
});

/* The strategies of one grid over consecutive race seeds, all cars together. */
const strategiesOverSeeds = (raceBalance: RaceBalance, seeds: number, race = circuit) =>
  Array.from({ length: seeds }, (_, seed) =>
    Object.values(aiStrategies({ seed, circuit: race, grid: gridOf(4), balance: raceBalance })),
  ).flat();

describe('strategyOptions', () => {
  it('lists the fastest plan first, with the quickest stop lap for its compounds', () => {
    const [fastest, second, third] = strategyOptions(circuit, balance);
    expect(fastest).toEqual({ strategy: softThenMedium, timeBehindFastestInSeconds: 0 });
    expect(second?.strategy).toEqual(softThenHard);
    expect(second?.timeBehindFastestInSeconds).toBeCloseTo(1.65);
    expect(third?.strategy).toEqual(mediumThenHard);
    expect(third?.timeBehindFastestInSeconds).toBeCloseTo(3.45);
  });

  it('gives back the same list for the same circuit and balance, and works out a new one for others', () => {
    const options = strategyOptions(circuit, balance);
    const cheapStops = { ...circuit, pitLossInSeconds: 0.5 };
    const oneCompound = { ...balance, pitRules: { minimumDryCompounds: 1 } };

    expect(strategyOptions(circuit, balance)).toBe(options);
    expect(strategyOptions(cheapStops, balance)).not.toBe(options);
    expect(strategyOptions(cheapStops, balance)).toBe(strategyOptions(cheapStops, balance));
    expect(strategyOptions(circuit, oneCompound)).not.toBe(options);
    /* A copy of the circuit with the same values gets the same plans, worked out again. */
    expect(strategyOptions({ ...circuit }, balance)).toEqual(options);
  });

  it('lists one plan for each set of compounds of a one-stop or a two-stop plan', () => {
    const options = strategyOptions(circuit, balance);
    /* 3 one-stop sets of two compounds, and 7 two-stop sets of three with at least two compounds. */
    expect(options.map(({ strategy }) => strategy.stops.length).sort()).toEqual([
      1, 1, 1, 2, 2, 2, 2, 2, 2, 2,
    ]);
    const times = options.map((option) => option.timeBehindFastestInSeconds);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('starts every plan on its softest compound and ends it on its hardest', () => {
    const softness = { soft: 0, medium: 1, hard: 2 };
    for (const { strategy } of strategyOptions(circuit, balance)) {
      const compounds = [strategy.startingCompound, ...strategy.stops.map((stop) => stop.compound)];
      const order = compounds.map((compound) => softness[compound]);
      expect(order).toEqual([...order].sort((a, b) => a - b));
    }
  });

  it('picks a two-stop plan when stops are cheap enough', () => {
    /* At 0.5 s a stop, two 4-lap soft stints (up to 0.6 s a lap) and 2 medium laps are quickest. */
    const [fastest] = strategyOptions({ ...circuit, pitLossInSeconds: 0.5 }, balance);
    expect(fastest?.strategy).toEqual({
      startingCompound: 'soft',
      stops: [
        { lap: 4, compound: 'soft' },
        { lap: 8, compound: 'medium' },
      ],
    });
  });

  it('keeps to the pit rules: one compound allows single-compound plans, three need all of them', () => {
    const oneCompound = strategyOptions(circuit, {
      ...balance,
      pitRules: { minimumDryCompounds: 1 },
    });
    /* 6 one-stop sets of any two compounds, 10 two-stop sets of any three. */
    expect(oneCompound).toHaveLength(6 + 10);
    const threeCompounds = strategyOptions(circuit, {
      ...balance,
      pitRules: { minimumDryCompounds: 3 },
    });
    expect(threeCompounds.map(({ strategy }) => strategy)).toEqual([
      {
        startingCompound: 'soft',
        stops: [
          { lap: 5, compound: 'medium' },
          { lap: 9, compound: 'hard' },
        ],
      },
    ]);
  });

  it('lists only one-stop plans on a circuit too short for two stops', () => {
    const options = strategyOptions({ ...circuit, laps: 2 }, balance);
    expect(options.map(({ strategy }) => strategy.stops)).toEqual([
      [{ lap: 1, compound: 'medium' }],
      [{ lap: 1, compound: 'hard' }],
      [{ lap: 1, compound: 'hard' }],
    ]);
  });
});

describe('strategyTimeBehindFastestInSeconds', () => {
  it('is 0 for the fastest option and agrees with the time behind of every other option', () => {
    for (const { strategy, timeBehindFastestInSeconds } of strategyOptions(circuit, balance)) {
      expect(strategyTimeBehindFastestInSeconds(strategy, circuit, balance)).toBeCloseTo(
        timeBehindFastestInSeconds,
        9,
      );
    }
  });

  it('times a stop on any lap: soft to lap 4 then 6 medium laps is 0.25 s behind', () => {
    /* Soft laps 0.2 × (0 + 1 + 2 + 3) = 1.2 s, medium laps 6 × 0.55 + 0.1 × 15 = 4.8 s. */
    const earlyStop: Strategy = {
      startingCompound: 'soft',
      stops: [{ lap: 4, compound: 'medium' }],
    };

    expect(strategyTimeBehindFastestInSeconds(earlyStop, circuit, balance)).toBeCloseTo(0.25, 9);
  });

  it('adds a pit loss for each stop, as for a three-stop plan', () => {
    /* 0.6 s on 3 softs, 1.95 s on 3 mediums, 2.2 s on 2 hards, 0.2 s on 2 softs, and 3 stops. */
    const threeStops: Strategy = {
      startingCompound: 'soft',
      stops: [
        { lap: 3, compound: 'medium' },
        { lap: 6, compound: 'hard' },
        { lap: 8, compound: 'soft' },
      ],
    };

    expect(strategyTimeBehindFastestInSeconds(threeStops, circuit, balance)).toBeCloseTo(
      4.95 + 60 - (5.75 + 20),
      9,
    );
  });
});

describe('aiStrategies', () => {
  it('puts every car on the fastest plan with no window and no shift', () => {
    const strategies = aiStrategies({ seed: 7, circuit, grid: gridOf(4), balance });
    expect(strategies).toEqual({
      a: softThenMedium,
      b: softThenMedium,
      c: softThenMedium,
      d: softThenMedium,
    });
  });

  it('picks only plans inside the window, the fastest most often', () => {
    /* A 2 s window holds soft-medium (weight 1) and soft-hard (weight 0.175), not medium-hard. */
    const strategies = strategiesOverSeeds(
      withAiStrategy({ planWindowInSeconds: 2, maxStopLapShift: 0 }),
      200,
    );
    const count = (strategy: Strategy) =>
      strategies.filter((picked) => JSON.stringify(picked) === JSON.stringify(strategy)).length;
    expect(count(softThenMedium) + count(softThenHard)).toBe(strategies.length);
    expect(count(softThenHard)).toBeGreaterThan(0);
    expect(count(softThenMedium)).toBeGreaterThan(3 * count(softThenHard));
  });

  it('moves each stop by up to the shift, every way it can', () => {
    const strategies = strategiesOverSeeds(
      withAiStrategy({ planWindowInSeconds: 0, maxStopLapShift: 1 }),
      100,
    );
    const stopLaps = new Set(strategies.map((strategy) => strategy.stops[0]?.lap));
    expect([...stopLaps].sort()).toEqual([4, 5, 6]);
  });

  it('keeps every stint at least a lap long however far stops move', () => {
    const shortRace = { ...circuit, laps: 3, pitLossInSeconds: 0 };
    const strategies = strategiesOverSeeds(
      withAiStrategy({ planWindowInSeconds: 100, maxStopLapShift: 5 }),
      100,
      shortRace,
    );
    for (const strategy of strategies) {
      expect(strategyProblems(strategy, shortRace, balance.pitRules)).toEqual([]);
    }
  });

  it('gives a car the same strategy whatever the other cars on the grid', () => {
    const varied = withAiStrategy({ planWindowInSeconds: 2, maxStopLapShift: 1 });
    for (let seed = 0; seed < 50; seed++) {
      const [a, b, c] = gridOf(3);
      const x: Entry = { driverId: 'x', teamId: 'team-x' };
      if (!a || !b || !c) throw new Error('gridOf(3) holds three entries');
      const grid = [a, b, c];
      const otherGrid = [x, b, a];
      const strategies = aiStrategies({ seed, circuit, grid, balance: varied });
      const otherStrategies = aiStrategies({ seed, circuit, grid: otherGrid, balance: varied });
      /* b keeps grid slot 1, so it keeps its strategy. */
      expect(otherStrategies.b).toEqual(strategies.b);
    }
  });

  it('gives the same strategies for the same seed', () => {
    const varied = withAiStrategy({ planWindowInSeconds: 2, maxStopLapShift: 1 });
    const setup = { seed: 123, circuit, grid: gridOf(6), balance: varied };
    expect(aiStrategies(setup)).toEqual(aiStrategies(setup));
  });

  it('throws when no plan fits the circuit', () => {
    expect(() =>
      aiStrategies({ seed: 1, circuit: { ...circuit, laps: 1 }, grid: gridOf(2), balance }),
    ).toThrow(RangeError);
  });
});
