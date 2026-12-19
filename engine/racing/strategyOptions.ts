/**
 * The AI's race strategies. Plans are judged by the tyre model alone: their lap times on a car
 * running on its own with no noise, plus their pit losses. A car's pace adds the same time to
 * every lap, so the same plans are fastest for every car, and one list per circuit serves the
 * whole grid and the player's suggestion.
 *
 * AI cars then vary around the fastest plan, with draws from the race seed taken after qualifying's
 * (see weekendDraws.ts), by grid slot, so a car's strategy depends only on the race seed and its
 * grid slot.
 */
import { clamp, floatAtDraw, MAX_RATING } from '../shared';
import type { RaceBalance, TyreBalance } from './balance';
import {
  tyreCompoundSchema,
  type Circuit,
  type Entry,
  type PlannedStop,
  type Strategy,
  type TyreCompound,
} from './schema';
import { lapTime, wearMultiplier } from './tyres';
import { firstStrategyDraw, STRATEGY_DRAWS_PER_CAR } from './weekendDraws';

/** A plan for a circuit, with how it compares to the fastest one. */
export interface StrategyOption {
  readonly strategy: Strategy;
  /**
   * How much longer the plan takes over the race than the fastest option, in the tyre model, in
   * seconds: 0 for the fastest.
   */
  readonly timeBehindFastestInSeconds: number;
}

export interface AiStrategySetup {
  /** The race seed, an unsigned 32-bit integer. */
  readonly seed: number;
  readonly circuit: Circuit;
  /** Every entry in starting order, from qualifying: index 0 is on pole. */
  readonly grid: readonly Entry[];
  readonly balance: RaceBalance;
}

/*
 * Plans have one or two stops: three stops are never close to the fastest plan. Each car's draws,
 * `STRATEGY_DRAWS_PER_CAR`, are one to pick its plan and one to move each of these stops.
 */
const MOST_STOPS = STRATEGY_DRAWS_PER_CAR - 1;

/* One stint of a plan while its laps are being shared out. */
interface StintPlan {
  readonly compound: TyreCompound;
  laps: number;
  /** The time the stint's next lap would take, at a tyre age of `laps`, in seconds. */
  nextLapInSeconds: number;
}

/*
 * Each circuit's options, by the balance they were worked out with, built on first use. Circuits
 * and balances are replaced, never changed in place, so the options cannot go stale, and an
 * object that is no longer used takes its entries with it.
 */
const optionsByCircuit = new WeakMap<Circuit, WeakMap<RaceBalance, readonly StrategyOption[]>>();

/**
 * The fastest one-stop and two-stop plan for every set of compounds the pit rules allow, fastest
 * first, with each plan's stints from the softest compound to the hardest. In the tyre model a
 * plan takes the same time whatever order its stints come in, so softer first settles the order;
 * plans that take the same time keep the order of their compound sets, softest first.
 *
 * The options depend only on the circuit and the balance, so they are worked out the first time
 * a circuit and balance are asked for, and that same list is given back every time after.
 */
export function strategyOptions(circuit: Circuit, balance: RaceBalance): readonly StrategyOption[] {
  let byBalance = optionsByCircuit.get(circuit);
  if (!byBalance) {
    byBalance = new WeakMap();
    optionsByCircuit.set(circuit, byBalance);
  }
  let options = byBalance.get(balance);
  if (!options) {
    options = workOutStrategyOptions(circuit, balance);
    byBalance.set(balance, options);
  }
  return options;
}

/* The options `strategyOptions` gives, worked out from the tyre model. */
function workOutStrategyOptions(circuit: Circuit, balance: RaceBalance): StrategyOption[] {
  const lapTimes = lapTimesByTyreAge(circuit, balance.tyres);
  const plans = compoundSets(balance.pitRules.minimumDryCompounds)
    .filter((compounds) => compounds.length <= circuit.laps)
    .map((compounds) => fastestStints(compounds, circuit, lapTimes));
  const fastestInSeconds = Math.min(...plans.map((plan) => plan.timeInSeconds));
  return plans
    .sort((a, b) => a.timeInSeconds - b.timeInSeconds)
    .map(({ stints, timeInSeconds }) => ({
      strategy: strategyOfStints(stints),
      timeBehindFastestInSeconds: timeInSeconds - fastestInSeconds,
    }));
}

/**
 * How much longer a strategy takes over the race than the fastest option, in the tyre model, in
 * seconds: its stints' lap times for a car with the top pace and no noise, plus a pit loss for
 * each stop, against the same for the fastest option. Any strategy can be timed this way, such as
 * one the player edits, with 0 for one as quick as the fastest option. The strategy must have no
 * `strategyProblems` for the circuit: its stops are taken to be in lap order, within the race.
 */
export function strategyTimeBehindFastestInSeconds(
  strategy: Strategy,
  circuit: Circuit,
  balance: RaceBalance,
): number {
  const [fastest] = strategyOptions(circuit, balance);
  if (!fastest) throw new RangeError(`No strategy fits ${circuit.id}`);
  return (
    strategyTimeInSeconds(strategy, circuit, balance.tyres) -
    strategyTimeInSeconds(fastest.strategy, circuit, balance.tyres)
  );
}

/**
 * Each car's strategy, by driver id. A car picks one of the plans less than `planWindowInSeconds`
 * behind the fastest (the fastest alone when it is 0), each with a weight of 1 minus its time
 * behind over the window, so the fastest is likeliest. Then each stop moves by a whole number of
 * laps from -`maxStopLapShift` to +`maxStopLapShift`, each as likely, kept so that every stint
 * lasts at least a lap. Throws when no plan fits the circuit.
 */
export function aiStrategies({
  seed,
  circuit,
  grid,
  balance,
}: AiStrategySetup): Record<string, Strategy> {
  const { planWindowInSeconds, maxStopLapShift } = balance.aiStrategy;
  const options = strategyOptions(circuit, balance);
  const [fastest] = options;
  if (!fastest) throw new RangeError(`No strategy fits ${circuit.id}`);
  const choices = options.filter(
    (option) => option === fastest || option.timeBehindFastestInSeconds < planWindowInSeconds,
  );
  const weights = choices.map((option) =>
    planWindowInSeconds === 0 ? 1 : 1 - option.timeBehindFastestInSeconds / planWindowInSeconds,
  );

  const firstDrawOfAll = firstStrategyDraw(grid.length);
  return Object.fromEntries(
    grid.map((entry, gridSlot) => {
      const firstDraw = firstDrawOfAll + gridSlot * STRATEGY_DRAWS_PER_CAR;
      const { strategy } = weightedPick(choices, weights, floatAtDraw(seed, firstDraw));
      const stops = shiftStops(strategy.stops, circuit.laps, maxStopLapShift, (stopIndex) =>
        floatAtDraw(seed, firstDraw + 1 + stopIndex),
      );
      return [entry.driverId, { ...strategy, stops }];
    }),
  );
}

/*
 * Every set of compounds a one-stop or a two-stop plan can use, from the softest to the hardest
 * within each set, with at least `minimumDryCompounds` different ones: the one-stop sets first,
 * then the two-stop sets, each group softest first.
 */
function compoundSets(minimumDryCompounds: number): TyreCompound[][] {
  const compounds = tyreCompoundSchema.options;
  const sets: TyreCompound[][] = [];
  const extend = (set: TyreCompound[], from: number, stints: number) => {
    if (set.length === stints) {
      if (new Set(set).size >= minimumDryCompounds) sets.push(set);
      return;
    }
    for (let index = from; index < compounds.length; index++) {
      const compound = compounds[index];
      if (compound) extend([...set, compound], index, stints);
    }
  };
  for (let stops = 1; stops <= MOST_STOPS; stops++) extend([], 0, stops + 1);
  return sets;
}

/* Each compound's lap times at a circuit, in seconds, by tyre age: from 0 to the race's laps - 1. */
type LapTimesByTyreAge = Readonly<Record<TyreCompound, readonly number[]>>;

/*
 * Each compound's lap times for every tyre age a race can reach, for a car with the top pace and no
 * noise. Every car's pace adds the same time to all of its laps, so these rank plans for any car.
 */
function lapTimesByTyreAge(circuit: Circuit, tyres: TyreBalance): LapTimesByTyreAge {
  const circuitWearMultiplier = wearMultiplier(circuit.tyreStress, tyres);
  const stint = (compound: TyreCompound) =>
    Array.from({ length: circuit.laps }, (_, tyreAge) =>
      lapTime({ pace: MAX_RATING, compound, tyreAge, circuitWearMultiplier, noise: 0 }, tyres),
    );
  return { soft: stint('soft'), medium: stint('medium'), hard: stint('hard') };
}

/*
 * The quickest way to share the race's laps between stints on these compounds, and its time in
 * seconds with the pit losses. Every stint starts with one lap, then each lap left goes to the
 * stint whose next lap is quickest, the earlier stint on a tie. A stint's laps only get slower as
 * its tyres age, so this finds the quickest share.
 */
function fastestStints(
  compounds: readonly TyreCompound[],
  circuit: Circuit,
  lapTimes: LapTimesByTyreAge,
): { stints: StintPlan[]; timeInSeconds: number } {
  /* A stint never reaches the last tyre age of the table: another stint holds at least a lap. */
  const lapInSeconds = (compound: TyreCompound, tyreAge: number) =>
    lapTimes[compound][tyreAge] ?? Infinity;
  const stints = compounds.map((compound): StintPlan => ({
    compound,
    laps: 1,
    nextLapInSeconds: lapInSeconds(compound, 1),
  }));
  let timeInSeconds = (compounds.length - 1) * circuit.pitLossInSeconds;
  for (const compound of compounds) timeInSeconds += lapInSeconds(compound, 0);

  for (let lapsLeft = circuit.laps - compounds.length; lapsLeft > 0; lapsLeft--) {
    let quickest: StintPlan | undefined;
    for (const stint of stints) {
      if (!quickest || stint.nextLapInSeconds < quickest.nextLapInSeconds) quickest = stint;
    }
    if (!quickest) break;
    timeInSeconds += quickest.nextLapInSeconds;
    quickest.laps += 1;
    quickest.nextLapInSeconds = lapInSeconds(quickest.compound, quickest.laps);
  }
  return { stints, timeInSeconds };
}

/*
 * A strategy's time over the race in the tyre model, in seconds: every stint's laps, from a tyre
 * age of 0, for a car with the top pace and no noise, plus the pit loss of each stop.
 */
function strategyTimeInSeconds(
  { startingCompound, stops }: Strategy,
  circuit: Circuit,
  tyres: TyreBalance,
): number {
  const circuitWearMultiplier = wearMultiplier(circuit.tyreStress, tyres);
  let timeInSeconds = stops.length * circuit.pitLossInSeconds;
  let compound = startingCompound;
  let stintStartLap = 0;
  for (const stintEndLap of [...stops.map((stop) => stop.lap), circuit.laps]) {
    for (let tyreAge = 0; tyreAge < stintEndLap - stintStartLap; tyreAge++) {
      timeInSeconds += lapTime(
        { pace: MAX_RATING, compound, tyreAge, circuitWearMultiplier, noise: 0 },
        tyres,
      );
    }
    compound = stops.find((stop) => stop.lap === stintEndLap)?.compound ?? compound;
    stintStartLap = stintEndLap;
  }
  return timeInSeconds;
}

/* Stints as a strategy: the first stint's compound, then a stop at the end of each other stint. */
function strategyOfStints(stints: readonly StintPlan[]): Strategy {
  const [first, ...later] = stints;
  if (!first) throw new RangeError('A plan has at least one stint');
  let lap = first.laps;
  const stops = later.map(({ compound, laps }): PlannedStop => {
    const stop = { lap, compound };
    lap += laps;
    return stop;
  });
  return { startingCompound: first.compound, stops };
}

/* The item a uniform draw in [0, 1) lands on, each with a chance proportional to its weight. */
function weightedPick<Item>(
  items: readonly Item[],
  weights: readonly number[],
  draw: number,
): Item {
  let remaining = draw * weights.reduce((total, weight) => total + weight, 0);
  for (const [index, item] of items.entries()) {
    remaining -= weights[index] ?? 0;
    if (remaining < 0) return item;
  }
  /* Rounding can leave a sliver past the last weight. */
  const last = items[items.length - 1];
  if (last === undefined) throw new RangeError('Nothing to pick from');
  return last;
}

/*
 * The stops, each moved by a whole number of laps from -`maxShift` to +`maxShift`, picked by its
 * draw. Each stop stays after the one before it and leaves at least a lap for every stint after
 * it, so the strategy keeps to the pit rules.
 */
function shiftStops(
  stops: readonly PlannedStop[],
  laps: number,
  maxShift: number,
  drawForStop: (stopIndex: number) => number,
): PlannedStop[] {
  let previousLap = 0;
  return stops.map((stop, stopIndex) => {
    const shift = Math.floor(drawForStop(stopIndex) * (2 * maxShift + 1)) - maxShift;
    const latestLap = laps - (stops.length - stopIndex);
    const lap = clamp(stop.lap + shift, previousLap + 1, latestLap);
    previousLap = lap;
    return { ...stop, lap };
  });
}
