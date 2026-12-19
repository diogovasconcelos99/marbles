import {
  strategyProblems,
  strategyTimeBehindFastestInSeconds,
  type Career,
  type Strategy,
  type TyreCompound,
  type UpcomingRaceWeekend,
} from '../../../engine';
import { namesOf } from '../../shared/names';

/** The most stops the player may plan. The AI never plans more than two. */
export const MOST_PLANNED_STOPS = 3;

/** How each compound is named on screen. */
export const COMPOUND_NAMES: Readonly<Record<TyreCompound, string>> = {
  soft: 'Soft',
  medium: 'Medium',
  hard: 'Hard',
};

export interface GridRow {
  /** 1-based starting position. */
  readonly position: number;
  readonly driverId: string;
  readonly driverName: string;
  readonly teamId: string;
  readonly teamName: string;
  readonly isPlayer: boolean;
  /** True when a mechanical failure in qualifying left the car without a time. */
  readonly noQualifyingTime: boolean;
}

export interface StrategyOptionRow {
  readonly strategy: Strategy;
  /** The plan in words, such as "Soft, then Medium from lap 27". */
  readonly summary: string;
  readonly stops: number;
  /** How much longer than the fastest option the plan takes in the tyre model, in seconds. */
  readonly timeBehindFastestInSeconds: number;
}

export interface RaceStrategyView {
  readonly year: number;
  /** 1-based. */
  readonly round: number;
  readonly rounds: number;
  readonly circuitName: string;
  readonly country: string;
  readonly laps: number;
  readonly pitLossInSeconds: number;
  /** How hard the circuit is on tyres, from 1 (gentle) to 5 (severe). */
  readonly tyreStress: number;
  readonly driverName: string;
  /** The player's 1-based starting position. */
  readonly gridPosition: number;
  /** Every car in starting order, from qualifying. */
  readonly grid: readonly GridRow[];
  /** The plan the player's car races if the player changes nothing: its own AI strategy. */
  readonly teamStrategy: Strategy;
  readonly teamStrategySummary: string;
  /** The fastest plan for each set of compounds, fastest first. */
  readonly options: readonly StrategyOptionRow[];
}

/** What is wrong with a plan, and how it compares to the fastest option. */
export interface PlanCheck {
  /** Sentences on why the plan may not be raced: empty for a plan that may be. */
  readonly problems: readonly string[];
  /** In the tyre model, in seconds. Null for a plan with problems, which cannot be timed. */
  readonly timeBehindFastestInSeconds: number | null;
}

/** The player's next race weekend, after qualifying, as the race strategy screen shows it. */
export function raceStrategyView(
  career: Career,
  { round, weekend, playerGridSlot, teamStrategy, options }: UpcomingRaceWeekend,
): RaceStrategyView {
  const { season, playerDriverId } = career;
  const names = namesOf(career);
  const { circuit, grid, qualifyingFailures } = weekend;
  const withoutTime = new Set(qualifyingFailures.map((car) => car.driverId));
  return {
    year: season.year,
    round,
    rounds: season.calendar.length,
    circuitName: circuit.name,
    country: circuit.country,
    laps: circuit.laps,
    pitLossInSeconds: circuit.pitLossInSeconds,
    tyreStress: circuit.tyreStress,
    driverName: names.driver(playerDriverId),
    gridPosition: playerGridSlot + 1,
    grid: grid.map((entry, gridSlot) => ({
      position: gridSlot + 1,
      driverId: entry.driverId,
      driverName: names.driver(entry.driverId),
      teamId: entry.teamId,
      teamName: names.team(entry.teamId),
      isPlayer: entry.driverId === playerDriverId,
      noQualifyingTime: withoutTime.has(entry.driverId),
    })),
    teamStrategy,
    teamStrategySummary: strategySummary(teamStrategy),
    options: options.map(({ strategy, timeBehindFastestInSeconds }) => ({
      strategy,
      summary: strategySummary(strategy),
      stops: strategy.stops.length,
      timeBehindFastestInSeconds,
    })),
  };
}

/** Checks a plan for the weekend's circuit: its problems, else its time behind the fastest option. */
export function checkPlan(
  career: Career,
  { weekend }: UpcomingRaceWeekend,
  plan: Strategy,
): PlanCheck {
  const { balance } = career.world;
  const problems = strategyProblems(plan, weekend.circuit, balance.pitRules);
  return {
    problems,
    timeBehindFastestInSeconds:
      problems.length > 0
        ? null
        : strategyTimeBehindFastestInSeconds(plan, weekend.circuit, balance),
  };
}

/**
 * A plan in words: its starting compound, then each new compound and the first lap on it, such as
 * "Soft, then Medium from lap 27". A stop's lap is its in-lap, so the new set starts the lap after.
 */
export function strategySummary({ startingCompound, stops }: Strategy): string {
  return [
    COMPOUND_NAMES[startingCompound],
    ...stops.map(({ lap, compound }) => `then ${COMPOUND_NAMES[compound]} from lap ${lap + 1}`),
  ].join(', ');
}

/** The plan with another starting compound. */
export function withStartingCompound(plan: Strategy, compound: TyreCompound): Strategy {
  return { ...plan, startingCompound: compound };
}

/** The plan with one stop, by its index, changed. Its place in the list stays as it was. */
export function withStopChanged(
  plan: Strategy,
  stopIndex: number,
  change: Partial<Strategy['stops'][number]>,
): Strategy {
  return {
    ...plan,
    stops: plan.stops.map((stop, index) => (index === stopIndex ? { ...stop, ...change } : stop)),
  };
}

/**
 * The plan with a stop added after its last one: halfway between that stop (or the start) and the
 * flag, onto the compound the car would be on. The pit rules may then need the compound changed.
 * No stop is added once the plan has `MOST_PLANNED_STOPS`.
 */
export function withStopAdded(plan: Strategy, laps: number): Strategy {
  if (plan.stops.length >= MOST_PLANNED_STOPS) return plan;
  const lastStop = plan.stops[plan.stops.length - 1];
  const fromLap = lastStop?.lap ?? 0;
  const lap = fromLap + Math.max(1, Math.floor((laps - fromLap) / 2));
  const compound = lastStop?.compound ?? plan.startingCompound;
  return { ...plan, stops: [...plan.stops, { lap, compound }] };
}

/** The plan without one stop, by its index. */
export function withStopRemoved(plan: Strategy, stopIndex: number): Strategy {
  return { ...plan, stops: plan.stops.filter((_, index) => index !== stopIndex) };
}
