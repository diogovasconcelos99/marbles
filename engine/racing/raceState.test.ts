import { describe, expect, it } from 'vitest';
import type { Season } from '../season';
import { integerPower } from '../shared';
import { fakeBalance } from '../testing/fakeWorld';
import type { RaceBalance } from './balance';
import { carAndDriverPace } from './pace';
import {
  applyRaceAction,
  createRace,
  currentCompound,
  isRaceFinished,
  raceResultOf,
  runToFlag,
  stepLap,
  strategyActions,
  strategyProblems,
  type RaceSetup,
} from './raceState';
import {
  raceResultSchema,
  type CarState,
  type Circuit,
  type Entry,
  type RaceState,
  type Strategy,
} from './schema';
import { lapTime } from './tyres';

/*
 * Round values set here, so retuning balance.json cannot break these tests: no randomness, no
 * wear and no failures unless a test asks for them, so every lap time can be worked out by hand.
 */
const balance: RaceBalance = {
  ...fakeBalance,
  weights: { car: 0.5, driver: 0.5 },
  raceNoise: 0,
  lapNoiseInSeconds: 0,
  start: { gapInSecondsPerGridSlot: 0.5 },
  overtaking: { gapThresholdInSeconds: 1, paceDeltaInSeconds: 0.5, followingGapInSeconds: 0.3 },
  pitRules: { minimumDryCompounds: 2 },
  tyres: {
    referenceLapInSeconds: 90,
    pacePointInSeconds: 0.1,
    stressWearFactor: 2,
    compounds: {
      soft: {
        paceOffsetInSeconds: 0,
        wearInSecondsPerLap: 0,
        cliffLap: 100,
        dropOffInSecondsPerLap: 0,
      },
      medium: {
        paceOffsetInSeconds: 0.5,
        wearInSecondsPerLap: 0,
        cliffLap: 100,
        dropOffInSecondsPerLap: 0,
      },
      hard: {
        paceOffsetInSeconds: 1,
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

/* Cars a, b, c... on the grid in that order, each in its own team with the given pace (car and driver alike). */
const gridOf = (count: number): Entry[] =>
  Array.from({ length: count }, (_, i) => {
    const id = String.fromCharCode(97 + i);
    return { driverId: id, teamId: `team-${id}` };
  });

const ratingsOf = (
  grid: readonly Entry[],
  paces: readonly number[],
  reliability = 1,
): Season['ratings'] => ({
  cars: Object.fromEntries(
    grid.map(({ teamId }, i) => [teamId, { carRating: paces[i] ?? 80, reliability }]),
  ),
  race: Object.fromEntries(grid.map(({ driverId }, i) => [driverId, paces[i] ?? 80])),
  qualifying: Object.fromEntries(grid.map(({ driverId }, i) => [driverId, paces[i] ?? 80])),
  freeAgents: {},
});

const noStops: Strategy = { startingCompound: 'soft', stops: [] };
const oneStop = (lap: number): Strategy => ({
  startingCompound: 'medium',
  stops: [{ lap, compound: 'hard' }],
});
/* With one compound needed, a car may run the whole race on one set. */
const oneCompound: RaceBalance = { ...balance, pitRules: { minimumDryCompounds: 1 } };

interface SetupOptions {
  readonly paces?: readonly number[];
  readonly strategies?: Readonly<Record<string, Strategy>>;
  readonly reliability?: number;
  readonly balance?: RaceBalance;
  readonly seed?: number;
  readonly circuit?: Circuit;
}

/* A race of `paces.length` cars, every one on softs without stopping unless told otherwise. */
const setupOf = ({
  paces = [80, 80],
  strategies = {},
  reliability = 1,
  balance: raceBalance = oneCompound,
  seed = 7,
  circuit: raced = circuit,
}: SetupOptions = {}): RaceSetup => {
  const grid = gridOf(paces.length);
  return {
    seed,
    circuit: raced,
    grid,
    strategies: Object.fromEntries(
      grid.map(({ driverId }) => [driverId, strategies[driverId] ?? noStops]),
    ),
    balance: raceBalance,
    form: { drivers: {} },
    ratings: ratingsOf(grid, paces, reliability),
  };
};

const stepLaps = (race: RaceState, laps: number, raceBalance: RaceBalance = oneCompound) => {
  for (let lap = 0; lap < laps; lap++) race = stepLap(race, raceBalance);
  return race;
};
const stepLapsToFlag = (race: RaceState, raceBalance: RaceBalance = oneCompound) =>
  stepLaps(race, race.circuit.laps - race.lapsCompleted, raceBalance);

const order = (race: RaceState) => race.cars.map((car) => car.entry.driverId);
const carOf = (race: RaceState, driverId: string): CarState => {
  const car = race.cars.find((other) => other.entry.driverId === driverId);
  if (!car) throw new Error(`No car ${driverId}`);
  return car;
};
/* A fresh-soft lap with no noise, for a car of this pace (car and driver alike). */
const softLap = (pace: number) => 90 + 0.1 * (99 - pace);

describe('createRace', () => {
  it('starts every car in grid order, each slot a gap behind the one ahead', () => {
    const race = createRace(setupOf({ paces: [80, 80, 80] }));

    expect(order(race)).toEqual(['a', 'b', 'c']);
    expect(race.cars.map((car) => car.raceTimeInSeconds)).toEqual([0, 0.5, 1]);
    expect(race.cars.map((car) => car.gridSlot)).toEqual([0, 1, 2]);
    expect(race.lapsCompleted).toBe(0);
  });

  it('applies each strategy as race actions', () => {
    const race = createRace(setupOf({ balance, strategies: { a: oneStop(4), b: oneStop(6) } }));

    expect(carOf(race, 'a')).toMatchObject({
      startingCompound: 'medium',
      tyreAge: 0,
      stopsMade: [],
      plannedStops: [{ lap: 4, compound: 'hard' }],
      retiredOnLap: null,
    });
    expect(carOf(race, 'b').plannedStops).toEqual([{ lap: 6, compound: 'hard' }]);
  });

  it('ends up where applying the strategies action by action does', () => {
    const twoStop: Strategy = {
      startingCompound: 'soft',
      stops: [
        { lap: 3, compound: 'medium' },
        { lap: 7, compound: 'hard' },
      ],
    };
    const setup = setupOf({
      balance,
      paces: [80, 82, 84],
      strategies: { a: oneStop(4), b: twoStop, c: oneStop(6) },
    });
    const race = createRace(setup);
    /* The same cars with no tyres and no plans, then every action applied one at a time. */
    let actionByAction: RaceState = {
      ...race,
      cars: race.cars.map((car) => ({ ...car, startingCompound: null, plannedStops: [] })),
    };
    for (const entry of setup.grid) {
      const strategy = setup.strategies[entry.driverId];
      if (!strategy) throw new Error(`No strategy for ${entry.driverId}`);
      for (const action of strategyActions(entry.driverId, strategy)) {
        actionByAction = applyRaceAction(actionByAction, action);
      }
    }

    expect(race).toEqual(actionByAction);
  });

  it("takes the car's race pace from car and driver, plus the race's noise", () => {
    const setup = setupOf({ paces: [80, 90] });
    const race = createRace(setup);
    const expected = carAndDriverPace(
      setup.balance.weights,
      setup,
      { driverId: 'b', teamId: 'team-b' },
      'race',
    );

    expect(carOf(race, 'b').racePace).toBeCloseTo(expected);

    const noisy = createRace(
      setupOf({ paces: [80, 90], balance: { ...oneCompound, raceNoise: 2 } }),
    );
    expect(carOf(noisy, 'b').racePace).not.toBeCloseTo(expected);
  });

  it('turns reliability into a failure chance per lap that leaves the reliability over the race', () => {
    const race = createRace(setupOf({ reliability: 0.6 }));
    const { failureChancePerLap } = carOf(race, 'a');

    expect(integerPower(1 - failureChancePerLap, circuit.laps)).toBeCloseTo(0.6, 12);
    expect(carOf(createRace(setupOf({ reliability: 1 })), 'a').failureChancePerLap).toBe(0);
  });

  it('is the same for the same seed, and draws different noise for another seed', () => {
    const noisy = { ...oneCompound, raceNoise: 2 };

    expect(createRace(setupOf({ balance: noisy }))).toEqual(
      createRace(setupOf({ balance: noisy })),
    );
    expect(carOf(createRace(setupOf({ balance: noisy, seed: 8 })), 'a').racePace).not.toBe(
      carOf(createRace(setupOf({ balance: noisy })), 'a').racePace,
    );
  });

  it('refuses a strategy that breaks the two-compound rule', () => {
    expect(() => createRace(setupOf({ balance }))).toThrow(/a: It uses 1 dry compound/);
  });

  it('refuses a grid with a car twice, a car without a strategy or a strategy without a car', () => {
    const setup = setupOf();
    const [first] = setup.grid;
    if (!first) throw new Error('No grid');

    expect(() => createRace({ ...setup, grid: [first, first] })).toThrow(RangeError);
    expect(() => createRace({ ...setup, strategies: { a: noStops } })).toThrow(/b has no strategy/);
    expect(() => createRace({ ...setup, strategies: { ...setup.strategies, z: noStops } })).toThrow(
      /z has a strategy/,
    );
    expect(() => createRace({ ...setup, seed: -1 })).toThrow(RangeError);
  });
});

describe('strategyProblems', () => {
  const problems = (strategy: Strategy, minimumDryCompounds = 2) =>
    strategyProblems(strategy, circuit, { minimumDryCompounds });

  it('finds nothing wrong with stops in lap order on two compounds', () => {
    expect(problems(oneStop(5))).toEqual([]);
    expect(
      problems({
        startingCompound: 'soft',
        stops: [
          { lap: 3, compound: 'soft' },
          { lap: 6, compound: 'medium' },
        ],
      }),
    ).toEqual([]);
  });

  it('enforces the two-compound rule, which a ruleset can lift', () => {
    expect(problems(noStops)).toHaveLength(1);
    expect(
      problems({ startingCompound: 'hard', stops: [{ lap: 5, compound: 'hard' }] }),
    ).toHaveLength(1);
    expect(problems(noStops, 1)).toEqual([]);
  });

  it('refuses stops outside the race, on the last lap or out of lap order', () => {
    expect(problems(oneStop(0))).toHaveLength(1);
    expect(problems(oneStop(circuit.laps))).toHaveLength(1);
    expect(problems(oneStop(circuit.laps - 1))).toEqual([]);
    expect(
      problems({
        startingCompound: 'soft',
        stops: [
          { lap: 6, compound: 'medium' },
          { lap: 6, compound: 'hard' },
        ],
      }),
    ).toHaveLength(1);
  });
});

describe('strategyActions', () => {
  it('is the starting tyre, then a pit for each stop', () => {
    expect(strategyActions('a', oneStop(4))).toEqual([
      { type: 'chooseStartingTyre', driverId: 'a', compound: 'medium' },
      { type: 'pit', driverId: 'a', lap: 4, compound: 'hard' },
    ]);
  });
});

describe('applyRaceAction', () => {
  const race = createRace(setupOf());

  it('keeps planned stops in lap order and leaves the state it was given unchanged', () => {
    const later = applyRaceAction(race, { type: 'pit', driverId: 'a', lap: 7, compound: 'hard' });
    const both = applyRaceAction(later, { type: 'pit', driverId: 'a', lap: 3, compound: 'medium' });

    expect(carOf(both, 'a').plannedStops.map((stop) => stop.lap)).toEqual([3, 7]);
    expect(carOf(race, 'a').plannedStops).toEqual([]);
  });

  it('changes the starting tyre only before the start', () => {
    const changed = applyRaceAction(race, {
      type: 'chooseStartingTyre',
      driverId: 'b',
      compound: 'hard',
    });
    expect(carOf(changed, 'b').startingCompound).toBe('hard');

    const started = stepLap(race, oneCompound);
    expect(() =>
      applyRaceAction(started, { type: 'chooseStartingTyre', driverId: 'b', compound: 'hard' }),
    ).toThrow(RangeError);
  });

  it('refuses a stop on a lap already run, on the last lap, or twice on one lap', () => {
    const started = stepLaps(race, 3);
    const pit = (lap: number) => ({ type: 'pit', driverId: 'a', lap, compound: 'hard' }) as const;

    expect(() => applyRaceAction(started, pit(3))).toThrow(RangeError);
    expect(() => applyRaceAction(started, pit(circuit.laps))).toThrow(RangeError);
    expect(() => applyRaceAction(applyRaceAction(started, pit(5)), pit(5))).toThrow(RangeError);
    expect(carOf(applyRaceAction(started, pit(4)), 'a').plannedStops).toEqual([
      { lap: 4, compound: 'hard' },
    ]);
  });

  it('refuses a car that is not in the race, or one that has retired', () => {
    expect(() =>
      applyRaceAction(race, { type: 'pit', driverId: 'nobody', lap: 4, compound: 'hard' }),
    ).toThrow(/nobody is not in this race/);

    const broken = stepLap(createRace(setupOf({ reliability: 0 })), oneCompound);
    expect(() =>
      applyRaceAction(broken, { type: 'pit', driverId: 'a', lap: 4, compound: 'hard' }),
    ).toThrow(/a has retired/);
  });
});

describe('stepLap', () => {
  it("adds each car's lap time from the tyre model to its race time", () => {
    const race = stepLap(createRace(setupOf({ paces: [90, 80] })), oneCompound);
    const expected = lapTime(
      { pace: 90, compound: 'soft', tyreAge: 0, circuitWearMultiplier: 1, noise: 0 },
      oneCompound.tyres,
    );

    expect(carOf(race, 'a').raceTimeInSeconds).toBeCloseTo(expected);
    expect(carOf(race, 'a').raceTimeInSeconds).toBeCloseTo(softLap(90));
    expect(race.lapsCompleted).toBe(1);
  });

  it('ages the tyres by one lap every lap', () => {
    const race = stepLaps(createRace(setupOf()), 4);
    expect(race.cars.map((car) => car.tyreAge)).toEqual([4, 4]);
  });

  it('puts the pit loss on the in-lap and starts a fresh set of the new compound on the next', () => {
    const start = createRace(setupOf({ paces: [80], balance, strategies: { a: oneStop(3) } }));
    const inLap = stepLaps(start, 3, balance);
    const outLap = stepLap(inLap, balance);
    const medium = softLap(80) + 0.5;
    const hard = softLap(80) + 1;

    expect(carOf(inLap, 'a').raceTimeInSeconds).toBeCloseTo(3 * medium + 20);
    expect(carOf(inLap, 'a')).toMatchObject({
      tyreAge: 0,
      stopsMade: [{ lap: 3, compound: 'hard' }],
      plannedStops: [],
    });
    expect(currentCompound(carOf(inLap, 'a'))).toBe('hard');
    expect(carOf(outLap, 'a').raceTimeInSeconds).toBeCloseTo(3 * medium + 20 + hard);
    expect(carOf(outLap, 'a').tyreAge).toBe(1);
  });

  it('holds up a quicker car behind that is not quick enough to pass, a following gap back', () => {
    /* b is 0.3 s a lap quicker, under the 0.5 s it needs. */
    const race = stepLap(createRace(setupOf({ paces: [80, 83] })), oneCompound);

    expect(order(race)).toEqual(['a', 'b']);
    expect(carOf(race, 'b').raceTimeInSeconds - carOf(race, 'a').raceTimeInSeconds).toBeCloseTo(
      0.3,
    );
  });

  it('lets a car close enough behind and quick enough get past', () => {
    /* b is 1 s a lap quicker and starts 0.5 s behind. */
    const race = stepLap(createRace(setupOf({ paces: [80, 90] })), oneCompound);

    expect(order(race)).toEqual(['b', 'a']);
    expect(carOf(race, 'b').raceTimeInSeconds).toBeCloseTo(0.5 + softLap(90));
    expect(carOf(race, 'a').raceTimeInSeconds).toBeCloseTo(softLap(80));
  });

  it('keeps a quicker car too far behind from passing, so it is held up when it catches up', () => {
    const farApart = { ...oneCompound, start: { gapInSecondsPerGridSlot: 1.5 } };
    const race = stepLap(createRace(setupOf({ paces: [80, 90], balance: farApart })), farApart);

    expect(order(race)).toEqual(['a', 'b']);
    expect(carOf(race, 'b').raceTimeInSeconds - carOf(race, 'a').raceTimeInSeconds).toBeCloseTo(
      0.5,
    );

    const caughtUp = stepLap(race, farApart);
    expect(order(caughtUp)).toEqual(['b', 'a']);
  });

  it('never lets a car past on a lucky lap: passes are judged without the lap noise', () => {
    /* Equal pace and a lap noise of 1 s, far above the 0.5 s pace delta. */
    const noisy = { ...oneCompound, lapNoiseInSeconds: 1 };
    for (const seed of [1, 2, 3, 4, 5]) {
      let race = createRace(setupOf({ paces: [80, 80, 80], balance: noisy, seed }));
      for (let lap = 0; lap < circuit.laps; lap++) {
        race = stepLap(race, noisy);
        expect(order(race)).toEqual(['a', 'b', 'c']);
      }
    }
  });

  it('lets a car with the pace to pass get past even on an unlucky lap', () => {
    /* b is 1 s a lap quicker, past the 0.5 s it needs, whatever its lap noise. */
    const noisy = { ...oneCompound, lapNoiseInSeconds: 1 };
    for (const seed of [1, 2, 3, 4, 5]) {
      const race = stepLap(createRace(setupOf({ paces: [80, 90], balance: noisy, seed })), noisy);
      expect(order(race)).toEqual(['b', 'a']);
    }
  });

  it('lets each car pass at most one car a lap', () => {
    const race = stepLap(createRace(setupOf({ paces: [80, 80, 95] })), oneCompound);
    expect(order(race)).toEqual(['a', 'c', 'b']);
  });

  it('keeps race times in running order, every car on track at least a following gap apart', () => {
    const noisy = { ...oneCompound, lapNoiseInSeconds: 0.4 };
    let race = createRace(setupOf({ paces: [80, 84, 82, 86, 81, 85], balance: noisy }));
    while (!isRaceFinished(race)) {
      race = stepLap(race, noisy);
      const times = race.cars.map((car) => car.raceTimeInSeconds);
      times
        .slice(1)
        .forEach((time, i) => expect(time - (times[i] ?? 0)).toBeGreaterThanOrEqual(0.3 - 1e-9));
    }
  });

  it('lets cars past a car in the pits, which rejoins by its race time', () => {
    const start = createRace(
      setupOf({
        paces: [80, 80, 80],
        balance,
        strategies: { a: oneStop(1), b: oneStop(8), c: oneStop(8) },
      }),
    );
    const race = stepLap(start, balance);

    expect(order(race)).toEqual(['b', 'c', 'a']);
    expect(carOf(race, 'a').raceTimeInSeconds).toBeCloseTo(softLap(80) + 0.5 + 20);
  });

  it('retires cars that break down, behind the running cars, the latest to retire first', () => {
    const allBreak = stepLap(
      createRace(setupOf({ paces: [80, 80, 80], reliability: 0 })),
      oneCompound,
    );

    expect(allBreak.cars.map((car) => car.retiredOnLap)).toEqual([1, 1, 1]);
    expect(order(allBreak)).toEqual(['a', 'b', 'c']);
    expect(allBreak.cars.map((car) => car.raceTimeInSeconds)).toEqual([0, 0.5, 1]);

    const finished = stepLapsToFlag(createRace(setupOf({ paces: [80, 80, 80] })));
    expect(finished.cars.every((car) => car.retiredOnLap === null)).toBe(true);
  });

  it('breaks cars down about as often as their reliability says over a race', () => {
    let finishes = 0;
    const races = 2000;
    for (let seed = 0; seed < races; seed++) {
      const race = stepLapsToFlag(createRace(setupOf({ paces: [80], reliability: 0.7, seed })));
      if (race.cars[0]?.retiredOnLap === null) finishes += 1;
    }
    expect(finishes / races).toBeGreaterThan(0.66);
    expect(finishes / races).toBeLessThan(0.74);
  });

  it('spreads lap noise with the standard deviation asked for, never beyond its bounds', () => {
    const noisy = { ...oneCompound, lapNoiseInSeconds: 0.2 };
    const deviations: number[] = [];
    for (let seed = 0; seed < 200; seed++) {
      let race = createRace(setupOf({ paces: [80], balance: noisy, seed }));
      while (!isRaceFinished(race)) {
        const before = carOf(race, 'a').raceTimeInSeconds;
        race = stepLap(race, noisy);
        deviations.push(carOf(race, 'a').raceTimeInSeconds - before - softLap(80));
      }
    }
    const spread = Math.sqrt(
      deviations.reduce((sum, value) => sum + value * value, 0) / deviations.length,
    );

    expect(spread).toBeGreaterThan(0.18);
    expect(spread).toBeLessThan(0.22);
    expect(Math.max(...deviations.map(Math.abs))).toBeLessThanOrEqual(0.2 * Math.sqrt(6));
  });

  it('plays out the same for the same seed and actions', () => {
    const noisy = { ...balance, raceNoise: 2, lapNoiseInSeconds: 0.3 };
    const setup = setupOf({
      paces: [84, 82, 86, 80],
      reliability: 0.8,
      balance: noisy,
      strategies: { a: oneStop(4), b: oneStop(5), c: oneStop(6), d: oneStop(3) },
    });

    expect(stepLapsToFlag(createRace(setup), noisy)).toEqual(
      stepLapsToFlag(createRace(setup), noisy),
    );
  });

  it("never changes another car's luck when one car changes its strategy", () => {
    /* Cars far apart, so traffic cannot link them: only their draws could. */
    const noisy = {
      ...balance,
      raceNoise: 2,
      lapNoiseInSeconds: 0.3,
      start: { gapInSecondsPerGridSlot: 500 },
    };
    const raced = (stopLap: number) =>
      stepLapsToFlag(
        createRace(
          setupOf({
            paces: [80, 80, 80],
            reliability: 0.9,
            balance: noisy,
            strategies: { a: oneStop(5), b: oneStop(stopLap), c: oneStop(5) },
          }),
        ),
        noisy,
      );

    expect(carOf(raced(2), 'b')).not.toEqual(carOf(raced(8), 'b'));
    expect(carOf(raced(2), 'a')).toEqual(carOf(raced(8), 'a'));
    expect(carOf(raced(2), 'c')).toEqual(carOf(raced(8), 'c'));
  });

  it('refuses a car with no starting tyre, and any lap after the flag', () => {
    const race = createRace(setupOf());
    const untyred: RaceState = {
      ...race,
      cars: race.cars.map((car) => ({ ...car, startingCompound: null })),
    };
    expect(() => stepLap(untyred, oneCompound)).toThrow(/no starting tyre/);

    const finished = stepLapsToFlag(race);
    expect(isRaceFinished(finished)).toBe(true);
    expect(() => stepLap(finished, oneCompound)).toThrow(/already over/);
  });
});

describe('runToFlag', () => {
  /* Noise, failures and stops, so the race has something of everything to agree on. */
  const noisy = { ...balance, raceNoise: 2, lapNoiseInSeconds: 0.3 };
  const setup = setupOf({
    paces: [84, 82, 86, 80],
    reliability: 0.8,
    balance: noisy,
    strategies: { a: oneStop(4), b: oneStop(5), c: oneStop(6), d: oneStop(3) },
  });

  it('ends the race just as running it lap by lap does', () => {
    for (let seed = 0; seed < 20; seed++) {
      const race = createRace({ ...setup, seed });
      expect(runToFlag(race, noisy)).toEqual(stepLapsToFlag(race, noisy));
    }
  });

  it('runs only the laps still to come of a race under way', () => {
    const underWay = stepLaps(createRace(setup), 4, noisy);

    expect(runToFlag(underWay, noisy)).toEqual(stepLapsToFlag(createRace(setup), noisy));
  });

  it('leaves the state it was given unchanged, and gives a finished race back as it was', () => {
    const race = createRace(setup);
    const before = structuredClone(race);
    const finished = runToFlag(race, noisy);

    expect(race).toEqual(before);
    expect(isRaceFinished(finished)).toBe(true);
    expect(runToFlag(finished, noisy)).toEqual(finished);
    expect(runToFlag(finished, noisy)).not.toBe(finished);
  });
});

describe('raceResultOf', () => {
  const grid = gridOf(4);
  const [a, b, c, d] = grid;
  if (!a || !b || !c || !d) throw new Error('The grid has four cars');
  const finished = runToFlag(createRace(setupOf({ paces: [80, 80, 80, 80] })), oneCompound);
  const carAt = (
    entry: Entry,
    gridSlot: number,
    raced: Pick<CarState, 'raceTimeInSeconds' | 'retiredOnLap' | 'stopsMade'>,
  ): CarState => ({
    ...carOf(finished, entry.driverId),
    gridSlot,
    startingCompound: 'soft',
    ...raced,
  });
  /*
   * At the flag: c and a running, in that order, then d (out on lap 7) and b (out on lap 3). The
   * race times are round values, so the gaps can be read off them.
   */
  const atTheFlag: RaceState = {
    ...finished,
    cars: [
      carAt(c, 2, {
        raceTimeInSeconds: 900,
        retiredOnLap: null,
        stopsMade: [{ lap: 5, compound: 'medium' }],
      }),
      carAt(a, 0, {
        raceTimeInSeconds: 912.3456,
        retiredOnLap: null,
        stopsMade: [
          { lap: 3, compound: 'hard' },
          { lap: 6, compound: 'soft' },
        ],
      }),
      carAt(d, 3, {
        raceTimeInSeconds: 540,
        retiredOnLap: 7,
        stopsMade: [{ lap: 4, compound: 'hard' }],
      }),
      carAt(b, 1, { raceTimeInSeconds: 180, retiredOnLap: 3, stopsMade: [] }),
    ],
  };

  it('classifies the running cars in finishing order, and lists the grid by grid slot', () => {
    const result = raceResultOf(atTheFlag, []);

    expect(result.circuitId).toBe('test-ring');
    expect(result.grid).toEqual([a, b, c, d]);
    expect(result.classified).toEqual([c, a]);
  });

  it('keeps the retired cars in the order of the race state, the latest to retire first', () => {
    expect(raceResultOf(atTheFlag, []).retired).toEqual([d, b]);
  });

  it('details each car in the order of the result: strategy codes, retirement laps and gaps', () => {
    expect(raceResultOf(atTheFlag, []).details).toEqual({
      strategyCodes: ['S5M', 'S3H6S', 'S4H', 'S'],
      retiredOnLaps: [7, 3],
      gapsToLeaderInSeconds: [0, 12.346],
    });
  });

  it('codes the stops each car made, which for a car still running are all it planned', () => {
    const race = runToFlag(
      createRace(setupOf({ balance, strategies: { a: oneStop(4), b: oneStop(6) } })),
      balance,
    );

    const result = raceResultOf(race, []);
    const codeByDriver = Object.fromEntries(
      result.classified.map((car, index) => [car.driverId, result.details?.strategyCodes[index]]),
    );

    expect(codeByDriver).toEqual({ a: 'M4H', b: 'M6H' });
  });

  it('records the qualifying failures as given, in a result the schema accepts', () => {
    const result = raceResultOf(atTheFlag, [d]);

    expect(result.qualifyingFailures).toEqual([d]);
    expect(raceResultSchema.parse(result)).toEqual(result);
  });

  it('refuses a race before the flag, or qualifying failures that are not the back of the grid', () => {
    expect(() => raceResultOf({ ...atTheFlag, lapsCompleted: 9 }, [])).toThrow(/not over/);
    expect(() => raceResultOf(atTheFlag, [a])).toThrow(/back of the grid/);
    expect(() => raceResultOf(atTheFlag, [d, c])).toThrow(/back of the grid/);
  });
});
