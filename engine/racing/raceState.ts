/**
 * The race state: a race run lap by lap, as `state + action -> new state`. A strategy is applied
 * as race actions before the start, and `stepLap` runs one lap for every car at a time: lap times
 * from the tyre model, overtaking, pit stops and mechanical failures. `runToFlag` runs every lap
 * still to come at once (the quick sim), and `raceResultOf` turns the finished race into a race
 * result: seasons race this way, through `simulateRace`.
 *
 * All of a race's randomness comes from its seed, after the draws qualifying and the AI strategies
 * take from it (see weekendDraws.ts), and each car's draws on each lap are picked by its grid slot
 * and the lap alone (`floatAtDraw`), so the same seed and actions always give the same race, and
 * changing one car's strategy never changes another car's luck.
 */
import type { Season } from '../season';
import { floatAtDraw, isUint32, wholeRoot } from '../shared';
import type { OvertakingBalance, RaceBalance } from './balance';
import { carAndDriverPace, carRatingsOf } from './pace';
import {
  failuresAreBackOfGrid,
  type CarState,
  type Circuit,
  type Entry,
  type RaceAction,
  type RaceResult,
  type RaceState,
  type Strategy,
  type TyreCompound,
} from './schema';
import { strategyCode } from './strategyCode';
import { lapTime, wearMultiplier } from './tyres';
import { firstRaceDraw } from './weekendDraws';

export interface RaceSetup {
  /** The race seed, an unsigned 32-bit integer. */
  readonly seed: number;
  readonly circuit: Circuit;
  /** Every entry in starting order, from qualifying: index 0 is on pole. */
  readonly grid: readonly Entry[];
  /** Each car's strategy, by driver id: one for every car on the grid. */
  readonly strategies: Readonly<Record<string, Strategy>>;
  readonly balance: RaceBalance;
  readonly form: Season['form'];
  /** The ratings the season is raced with. */
  readonly ratings: Season['ratings'];
}

/* A race state while a lap is being worked out: the same data, which `advanceLap` may change. */
type WorkingCar = { -readonly [Key in keyof CarState]: CarState[Key] };
interface WorkingRace extends Omit<RaceState, 'cars' | 'lapsCompleted'> {
  lapsCompleted: number;
  cars: WorkingCar[];
}

/* One running car's lap. */
interface LapRun {
  readonly car: WorkingCar;
  /** The car's race time when the lap starts, in seconds. */
  readonly startInSeconds: number;
  /** When the car would finish the lap in clean air, with nobody in its way, in seconds. */
  readonly cleanAirFinishInSeconds: number;
  /** When it does finish the lap, once traffic is settled, in seconds. */
  finishInSeconds: number;
  readonly pitting: boolean;
  /**
   * The lap the car would run in clean air without the lap's noise, in seconds: its pace on the
   * day and its tyres. Passing is judged on this.
   */
  readonly lapWithoutNoiseInSeconds: number;
}

/*
 * The draws a race takes from its seed, from `firstRaceDraw` on: first each car's pace noise for
 * the race, in grid order, then, lap by lap, each car's failure roll and lap noise.
 */
const PACE_NOISE_DRAWS = 12;
const DRAWS_PER_CAR_LAP = 3;
/* Two uniform draws minus 1 spread with a standard deviation of 1 / sqrt(6): this makes it 1. */
const TRIANGULAR_SCALE = Math.sqrt(6);

/**
 * A race on its grid before the first lap. Each car gets its race pace for the day (with the
 * race's noise, `raceNoise`, drawn from the seed), its failure chance per lap and its place off the
 * grid, and then its strategy as race actions. Throws when the grid holds a car twice, when a car
 * has no strategy or a car not on the grid has one, or when a strategy breaks the pit rules.
 */
export function createRace(setup: RaceSetup): RaceState {
  const { seed, circuit, grid, strategies, balance, form, ratings } = setup;
  if (!isUint32(seed)) throw new RangeError(`Seed must be an unsigned 32-bit integer, got ${seed}`);
  const onGrid = new Set(grid.map((entry) => entry.driverId));
  if (onGrid.size !== grid.length) throw new RangeError('The grid holds a car more than once');
  for (const driverId of Object.keys(strategies)) {
    if (!onGrid.has(driverId))
      throw new RangeError(`${driverId} has a strategy but is not on the grid`);
  }

  const cars = grid.map((entry, gridSlot): CarState => {
    const { reliability } = carRatingsOf(ratings, entry.teamId);
    return {
      entry,
      gridSlot,
      racePace:
        carAndDriverPace(balance.weights, { form, ratings }, entry, 'race') +
        balance.raceNoise * paceNoise(seed, grid.length, gridSlot),
      failureChancePerLap: 1 - wholeRoot(reliability, circuit.laps),
      raceTimeInSeconds: gridSlot * balance.start.gapInSecondsPerGridSlot,
      startingCompound: null,
      tyreAge: 0,
      stopsMade: [],
      plannedStops: [],
      retiredOnLap: null,
    };
  });

  /* The strategies' actions change this one list of cars, rather than copying it for each action. */
  const beforeTheStart = { circuit, lapsCompleted: 0 };
  for (const { driverId } of grid) {
    const strategy = strategies[driverId];
    if (!strategy) throw new RangeError(`${driverId} has no strategy`);
    const problems = strategyProblems(strategy, circuit, balance.pitRules);
    if (problems.length > 0) throw new RangeError(`${driverId}: ${problems.join('; ')}`);
    for (const action of strategyActions(driverId, strategy)) {
      applyRaceActionTo(cars, beforeTheStart, action);
    }
  }
  return { circuit, seed, lapsCompleted: 0, cars };
}

/**
 * What is wrong with a strategy for a circuit, as sentences: nothing for a strategy that may be
 * raced. Stops must come in lap order, one per lap, before the last lap, and the starting compound
 * and the stops' compounds together must hold at least `minimumDryCompounds` different ones (the
 * two-compound rule).
 */
export function strategyProblems(
  { startingCompound, stops }: Strategy,
  { laps }: Pick<Circuit, 'laps'>,
  { minimumDryCompounds }: RaceBalance['pitRules'],
): string[] {
  const problems: string[] = [];
  let previousLap = 0;
  for (const { lap } of stops) {
    if (!Number.isInteger(lap) || lap < 1 || lap >= laps) {
      problems.push(`A stop on lap ${lap} is not between lap 1 and lap ${laps - 1}`);
    } else if (lap <= previousLap) {
      problems.push(`The stop on lap ${lap} does not come after the stop before it`);
    }
    previousLap = lap;
  }
  const compounds = new Set([startingCompound, ...stops.map((stop) => stop.compound)]);
  if (compounds.size < minimumDryCompounds) {
    problems.push(
      `It uses ${compounds.size} dry compound(s), fewer than the ${minimumDryCompounds} the pit rules require`,
    );
  }
  return problems;
}

/** A strategy as the race actions that apply it: its starting tyre, then a pit for each stop. */
export function strategyActions(driverId: string, strategy: Strategy): RaceAction[] {
  return [
    { type: 'chooseStartingTyre', driverId, compound: strategy.startingCompound },
    ...strategy.stops.map(({ lap, compound }): RaceAction => ({
      type: 'pit',
      driverId,
      lap,
      compound,
    })),
  ];
}

/**
 * The race after one action. `chooseStartingTyre` sets a car's starting compound, before the first
 * lap only. `pit` plans a stop for a running car, on a lap still to come and before the last, with
 * at most one stop a lap. Throws for an action the race does not allow. The pit rules are checked
 * on whole strategies, by `createRace`, since a single action is only part of one.
 */
export function applyRaceAction(race: RaceState, action: RaceAction): RaceState {
  const cars = [...race.cars];
  applyRaceActionTo(cars, race, action);
  return { ...race, cars };
}

/*
 * Applies an action to a race's cars, changing the list in place: the car it acts on is replaced by
 * a changed copy, and the other cars stay as they are. Throws as `applyRaceAction` does.
 */
function applyRaceActionTo(
  cars: CarState[],
  race: Pick<RaceState, 'circuit' | 'lapsCompleted'>,
  action: RaceAction,
): void {
  const index = cars.findIndex((car) => car.entry.driverId === action.driverId);
  const car = cars[index];
  if (!car) throw new RangeError(`${action.driverId} is not in this race`);

  let changed: CarState;
  switch (action.type) {
    case 'chooseStartingTyre':
      if (race.lapsCompleted > 0)
        throw new RangeError('The starting tyre is chosen before the start');
      changed = { ...car, startingCompound: action.compound };
      break;
    case 'pit':
      if (car.retiredOnLap !== null) throw new RangeError(`${action.driverId} has retired`);
      if (action.lap <= race.lapsCompleted || action.lap >= race.circuit.laps) {
        throw new RangeError(
          `A stop on lap ${action.lap} is not on a lap still to run before the last`,
        );
      }
      if (car.plannedStops.some((stop) => stop.lap === action.lap)) {
        throw new RangeError(`${action.driverId} already has a stop on lap ${action.lap}`);
      }
      changed = {
        ...car,
        plannedStops: [...car.plannedStops, { lap: action.lap, compound: action.compound }].sort(
          (a, b) => a.lap - b.lap,
        ),
      };
      break;
  }
  cars[index] = changed;
}

/**
 * The race after its next lap. Every running car may break down, with its failure chance per lap,
 * and otherwise laps in the tyre model's time with its lap noise, plus the pit loss if it pits.
 * Cars on track then settle their places from the front: a car that starts the lap within
 * `gapThresholdInSeconds` of the car ahead and would lap more than `paceDeltaInSeconds` quicker in
 * clean air without the lap noise gets past it; a car that cannot pass is held up `followingGapInSeconds` behind it. Pitting cars take
 * no part in that and rejoin wherever their race time puts them, on their new compound from the
 * next lap. Throws once the race is over.
 */
export function stepLap(race: RaceState, balance: RaceBalance): RaceState {
  if (isRaceFinished(race)) throw new RangeError('The race is already over');
  const working: WorkingRace = { ...race, cars: race.cars.map((car) => ({ ...car })) };
  advanceLap(working, balance);
  return working;
}

/**
 * The race at the chequered flag, with no stops for decisions on the way: every lap still to run,
 * each run as `stepLap` runs it, so the race ends just as it would lap by lap. The state is copied
 * once, not on every lap. A race already over comes back as it was, copied.
 */
export function runToFlag(race: RaceState, balance: RaceBalance): RaceState {
  const working: WorkingRace = { ...race, cars: race.cars.map((car) => ({ ...car })) };
  while (!isRaceFinished(working)) advanceLap(working, balance);
  return working;
}

/**
 * A finished race as its result. The grid is the cars by grid slot, the classified cars are the
 * running ones in the order of their race times, and the retired ones come in the order the race
 * state keeps them: the latest to retire first, and cars that retired on the same lap in their
 * running order at the start of that lap. `qualifyingFailures` is recorded as given. The details
 * hold each car's starting compound and the stops it made, as a strategy code, each retired car's
 * lap of retirement, and each classified car's gap to the winner: the difference of their race
 * times, rounded to the thousandth. Throws before the flag, or when the qualifying failures are not
 * the back of the grid, in its order.
 */
export function raceResultOf(race: RaceState, qualifyingFailures: readonly Entry[]): RaceResult {
  if (!isRaceFinished(race)) throw new RangeError('The race is not over yet');
  const grid = [...race.cars].sort((a, b) => a.gridSlot - b.gridSlot).map((car) => car.entry);
  if (!failuresAreBackOfGrid({ grid, qualifyingFailures })) {
    throw new RangeError('The qualifying failures must be the back of the grid, in grid order');
  }
  const running = race.cars.filter((car) => car.retiredOnLap === null);
  const retired = race.cars.filter((car) => car.retiredOnLap !== null);
  const winnerTimeInSeconds = running[0]?.raceTimeInSeconds ?? 0;
  return {
    circuitId: race.circuit.id,
    grid,
    classified: running.map((car) => car.entry),
    retired: retired.map((car) => car.entry),
    qualifyingFailures: [...qualifyingFailures],
    details: {
      strategyCodes: [...running, ...retired].map(racedStrategyCode),
      retiredOnLaps: retired.map((car) => car.retiredOnLap ?? 0),
      gapsToLeaderInSeconds: running.map(
        (car) => Math.round((car.raceTimeInSeconds - winnerTimeInSeconds) * 1000) / 1000,
      ),
    },
  };
}

/* A car's starting compound and the stops it made, as a strategy code. */
function racedStrategyCode({ entry, startingCompound, stopsMade }: CarState): string {
  if (startingCompound === null) throw new RangeError(`${entry.driverId} has no starting tyre`);
  return strategyCode({ startingCompound, stops: stopsMade });
}

/** Whether every lap has been run: the chequered flag. */
export function isRaceFinished(race: Pick<RaceState, 'lapsCompleted' | 'circuit'>): boolean {
  return race.lapsCompleted >= race.circuit.laps;
}

/** The compound a car is on: its latest stop's, or the one it started on. */
export function currentCompound(
  car: Pick<CarState, 'startingCompound' | 'stopsMade'>,
): TyreCompound | null {
  return car.stopsMade[car.stopsMade.length - 1]?.compound ?? car.startingCompound;
}

/*
 * Runs the next lap on a working copy, changing it in place. `stepLap` copies the state first and
 * runs one lap; `runToFlag` copies it once and runs every lap left, with the same results.
 */
function advanceLap(race: WorkingRace, balance: RaceBalance): void {
  const { circuit, seed } = race;
  const lap = race.lapsCompleted + 1;
  const carCount = race.cars.length;
  const firstDrawOfLap =
    firstRaceDraw(carCount) + carCount * (PACE_NOISE_DRAWS + (lap - 1) * DRAWS_PER_CAR_LAP);
  const circuitWearMultiplier = wearMultiplier(circuit.tyreStress, balance.tyres);

  const onTrack: LapRun[] = [];
  const pitting: LapRun[] = [];
  const newlyRetired: WorkingCar[] = [];
  const retiredBefore: WorkingCar[] = [];
  for (const car of race.cars) {
    if (car.retiredOnLap !== null) {
      retiredBefore.push(car);
      continue;
    }
    const draw = firstDrawOfLap + car.gridSlot * DRAWS_PER_CAR_LAP;
    if (floatAtDraw(seed, draw) < car.failureChancePerLap) {
      car.retiredOnLap = lap;
      newlyRetired.push(car);
      continue;
    }
    const compound = currentCompound(car);
    if (compound === null) throw new RangeError(`${car.entry.driverId} has no starting tyre`);
    const triangular = floatAtDraw(seed, draw + 1) + floatAtDraw(seed, draw + 2) - 1;
    const noise = triangular * TRIANGULAR_SCALE * balance.lapNoiseInSeconds;
    const isPitting = car.plannedStops[0]?.lap === lap;
    const lapInSeconds =
      lapTime(
        { pace: car.racePace, compound, tyreAge: car.tyreAge, circuitWearMultiplier, noise },
        balance.tyres,
      ) + (isPitting ? circuit.pitLossInSeconds : 0);
    const run: LapRun = {
      car,
      startInSeconds: car.raceTimeInSeconds,
      cleanAirFinishInSeconds: car.raceTimeInSeconds + lapInSeconds,
      finishInSeconds: car.raceTimeInSeconds + lapInSeconds,
      pitting: isPitting,
      lapWithoutNoiseInSeconds: lapInSeconds - noise,
    };
    (isPitting ? pitting : onTrack).push(run);
  }

  /*
   * The cars on track, once traffic is settled, and the cars in the pits, together in finishing
   * order. The sort is stable, so on a tie a car on track stays ahead of a car that pitted.
   */
  const finishers = [...settleTraffic(onTrack, balance.overtaking), ...pitting].sort(
    (a, b) => a.finishInSeconds - b.finishInSeconds,
  );
  for (const { car, finishInSeconds, pitting: isPitting } of finishers) {
    car.raceTimeInSeconds = finishInSeconds;
    const [stop, ...laterStops] = car.plannedStops;
    if (isPitting && stop) {
      car.stopsMade = [...car.stopsMade, stop];
      car.plannedStops = laterStops;
      car.tyreAge = 0;
    } else {
      car.tyreAge += 1;
    }
  }
  race.cars = [...finishers.map((run) => run.car), ...newlyRetired, ...retiredBefore];
  race.lapsCompleted = lap;
}

/*
 * The cars on track this lap, from the front, in their order at the line, with their finish times
 * settled. Each car is weighed against the car now ahead of it only, so it passes at most one car a
 * lap, though a slow car can be passed by several.
 */
function settleTraffic(runs: readonly LapRun[], overtaking: OvertakingBalance): LapRun[] {
  const { followingGapInSeconds } = overtaking;
  const placed: LapRun[] = [];
  for (const run of runs) {
    const ahead = placed[placed.length - 1];
    if (!ahead) {
      placed.push(run);
    } else if (overtakes(run, ahead, overtaking)) {
      placed.pop();
      const front = placed[placed.length - 1];
      /* It crosses the line no later than the car it passed would have, and never past the next. */
      run.finishInSeconds = Math.min(run.cleanAirFinishInSeconds, ahead.finishInSeconds);
      if (front) {
        run.finishInSeconds = Math.max(
          run.finishInSeconds,
          front.finishInSeconds + followingGapInSeconds,
        );
      }
      ahead.finishInSeconds = Math.max(
        ahead.finishInSeconds,
        run.finishInSeconds + followingGapInSeconds,
      );
      placed.push(run, ahead);
    } else {
      run.finishInSeconds = Math.max(
        run.cleanAirFinishInSeconds,
        ahead.finishInSeconds + followingGapInSeconds,
      );
      placed.push(run);
    }
  }
  return placed;
}

/*
 * Whether a car gets past the car ahead: close enough at the start of the lap and quick enough on
 * it. Both cars are weighed on their clean-air laps without the lap noise, so only a car with more
 * pace on the day, from its car, its driver or its tyres, gets by: never one that is only lucky on
 * the lap, or one behind a car held up by another car's unlucky lap.
 */
function overtakes(run: LapRun, ahead: LapRun, overtaking: OvertakingBalance): boolean {
  const gapInSeconds = run.startInSeconds - ahead.startInSeconds;
  return (
    gapInSeconds <= overtaking.gapThresholdInSeconds &&
    ahead.lapWithoutNoiseInSeconds - run.lapWithoutNoiseInSeconds > overtaking.paceDeltaInSeconds
  );
}

/* A car's pace noise for the race, about standard normal: an Irwin-Hall sum, like nextGaussian. */
function paceNoise(seed: number, carCount: number, gridSlot: number): number {
  const firstDraw = firstRaceDraw(carCount) + gridSlot * PACE_NOISE_DRAWS;
  let sum = 0;
  for (let draw = 0; draw < PACE_NOISE_DRAWS; draw++) {
    sum += floatAtDraw(seed, firstDraw + draw);
  }
  return sum - PACE_NOISE_DRAWS / 2;
}
