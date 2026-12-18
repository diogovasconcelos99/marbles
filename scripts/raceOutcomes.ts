/**
 * How the races of simulated seasons play out, against real Formula 1: wins from pole and from the
 * front row, places moved from the grid, cars not classified and overtakes.
 *
 * Everything but the overtakes is read from the seasons' results. Overtakes need the laps, which a
 * result does not keep, so each race is run again from its race seed, lap by lap, and must end in
 * the very result the season recorded.
 */
import { isDeepStrictEqual } from 'node:util';
import { byId, createRng, SEED_YEAR, simulateSeason, type World } from '../engine';
import {
  aiStrategies,
  createRace,
  isRaceFinished,
  raceResultOf,
  stepLap,
  type RaceResult,
  type RaceState,
} from '../engine/racing';
import { createSeason, drawRaceSeed, type Season } from '../engine/season';

/**
 * 2014-2025 Grands Prix without sprints (251 races, Belgium 2021 left out), counted as the race
 * outcomes are counted here. Overtakes are from Pirelli and other published season counts, which
 * leave out lap 1 and places gained from pit stops, crashes or retirements.
 */
export const REAL_RACE_OUTCOMES = {
  poleWinShare: 0.534,
  frontRowWinShare: 0.769,
  averagePlacesMoved: 3.01,
  notClassifiedShare: 0.144,
  overtakesPerRace: 32.2,
} as const;

export interface RaceOutcomes {
  readonly races: number;
  /** Share of races won from pole, the first grid slot. */
  readonly poleWinShare: number;
  /** Share of races won from the first or second grid slot. */
  readonly frontRowWinShare: number;
  /** How many places, either way, a classified finisher ends from where they started. */
  readonly averagePlacesMoved: number;
  /** Share of starters that did not finish. */
  readonly notClassifiedShare: number;
  /** On-track passes a race from lap 2 on, as published counts take them. */
  readonly overtakesPerRace: number;
  /** On-track passes a race, lap 1 included. */
  readonly overtakesPerRaceWithLapOne: number;
}

/**
 * The outcomes of every race of `seasons` independent seed-year seasons, from seeds `firstSeed` on,
 * the same seasons `summarise` reads.
 */
export function raceOutcomes(world: World, seasons: number, firstSeed: number): RaceOutcomes {
  let races = 0;
  let poleWins = 0;
  let frontRowWins = 0;
  let placesMoved = 0;
  let finishes = 0;
  let starters = 0;
  let notClassified = 0;
  let overtakes = 0;
  let overtakesOnLapOne = 0;

  for (let i = 0; i < seasons; i++) {
    const seasonSeed = createRng((firstSeed + i) >>> 0);
    const { season } = simulateSeason(world, SEED_YEAR, seasonSeed);
    /* The season draws one race seed a race, in calendar order, once it has been created. */
    let { rng } = createSeason(world, SEED_YEAR, seasonSeed);

    for (const result of season.results) {
      const raceSeed = drawRaceSeed(rng);
      rng = raceSeed.rng;
      const passes = replayedPasses(world, season, result, raceSeed.seed);
      overtakes += passes.total;
      overtakesOnLapOne += passes.onLapOne;

      races += 1;
      const winnerStart = result.grid.findIndex(
        (car) => car.driverId === result.classified[0]?.driverId,
      );
      if (winnerStart === 0) poleWins += 1;
      if (winnerStart === 0 || winnerStart === 1) frontRowWins += 1;
      result.classified.forEach(({ driverId }, finish) => {
        const start = result.grid.findIndex((car) => car.driverId === driverId);
        placesMoved += Math.abs(start - finish);
        finishes += 1;
      });
      starters += result.grid.length;
      notClassified += result.retired.length;
    }
  }

  return {
    races,
    poleWinShare: poleWins / races,
    frontRowWinShare: frontRowWins / races,
    averagePlacesMoved: placesMoved / finishes,
    notClassifiedShare: notClassified / starters,
    overtakesPerRace: (overtakes - overtakesOnLapOne) / races,
    overtakesPerRaceWithLapOne: overtakes / races,
  };
}

/**
 * The race of `result` run again from its race seed, lap by lap, as the season ran it: on its grid,
 * with the AI strategies. Its passes on track, in all and on lap 1. Throws unless it ends in the
 * result the season recorded.
 */
function replayedPasses(
  world: World,
  season: Season,
  result: RaceResult,
  seed: number,
): { total: number; onLapOne: number } {
  const circuit = byId(world.circuits, result.circuitId);
  if (!circuit) throw new RangeError(`No circuit ${result.circuitId}`);
  const { grid } = result;
  let race = createRace({
    seed,
    circuit,
    grid,
    strategies: aiStrategies({ seed, circuit, grid, balance: world.balance }),
    balance: world.balance,
    form: season.form,
    ratings: season.ratings,
  });
  let total = 0;
  let onLapOne = 0;
  while (!isRaceFinished(race)) {
    const next = stepLap(race, world.balance);
    const passes = onTrackPasses(race, next);
    total += passes;
    if (next.lapsCompleted === 1) onLapOne = passes;
    race = next;
  }
  if (!isDeepStrictEqual(raceResultOf(race, result.qualifyingFailures ?? []), result)) {
    throw new Error(`The race at ${result.circuitId} did not replay as the season ran it`);
  }
  return { total, onLapOne };
}

/**
 * The passes made on track during the lap from `before` to `after`: pairs of cars that both ran the
 * whole lap without pitting on it and swapped places. A car that moves up because a car ahead
 * pitted or broke down has passed no one.
 */
export function onTrackPasses(before: RaceState, after: RaceState): number {
  const placeBefore = new Map(before.cars.map((car, place) => [car.entry.driverId, place]));
  const stopsBefore = new Map(before.cars.map((car) => [car.entry.driverId, car.stopsMade.length]));
  const raced = after.cars.filter(
    (car) =>
      car.retiredOnLap === null && car.stopsMade.length === stopsBefore.get(car.entry.driverId),
  );
  /* `after.cars` is in running order, so the cars listed after a car are behind it. */
  let passes = 0;
  raced.forEach((car, place) => {
    const startedFrom = placeBefore.get(car.entry.driverId) ?? 0;
    for (const ahead of raced.slice(place + 1)) {
      if ((placeBefore.get(ahead.entry.driverId) ?? 0) < startedFrom) passes += 1;
    }
  });
  return passes;
}
