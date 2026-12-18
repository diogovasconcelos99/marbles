/**
 * Times the race state on the seed world: each race's AI strategies are picked, then the quick sim
 * runs the race to the flag, as seasons do. Also times whole seasons: qualifying, the AI strategies
 * and the race of every round.
 * `npm run bench:race` reports both, and tests/raceState.performance.test.ts guards the races.
 */
import { loadSeedWorld, SEED_YEAR, type World } from '../engine';
import { aiStrategies, createRace, runToFlag } from '../engine/racing';
import { createSeason, simulateSeason } from '../engine/season';
import { createRng } from '../engine/shared';

export interface RaceTiming {
  readonly races: number;
  /** Laps run, counted once for every car still running on them. */
  readonly carLaps: number;
  readonly milliseconds: number;
  /** The mean time a race took, in microseconds. */
  readonly microsecondsPerRace: number;
}

/** Runs `races` races round the seed world's calendar, from consecutive race seeds. */
export function raceSimulationExecTimes(races: number, world: World = loadSeedWorld()): RaceTiming {
  const { entries, form, ratings } = createSeason(world, 2026, createRng(1)).season;
  let carLaps = 0;
  const startedAt = performance.now();
  for (let raceNumber = 0; raceNumber < races; raceNumber++) {
    const circuit = world.circuits[raceNumber % world.circuits.length];
    if (!circuit) throw new RangeError('The seed world has no circuits');
    const seed = raceNumber;
    const race = createRace({
      seed,
      circuit,
      grid: entries,
      strategies: aiStrategies({ seed, circuit, grid: entries, balance: world.balance }),
      balance: world.balance,
      form,
      ratings,
    });
    const finished = runToFlag(race, world.balance);
    /* A car that broke down on a lap did not complete it. */
    for (const car of finished.cars) {
      carLaps += car.retiredOnLap === null ? circuit.laps : car.retiredOnLap - 1;
    }
  }
  const milliseconds = performance.now() - startedAt;
  return { races, carLaps, milliseconds, microsecondsPerRace: (milliseconds * 1000) / races };
}

export interface SeasonTiming {
  readonly seasons: number;
  readonly milliseconds: number;
  /** The mean time a season took, in milliseconds. */
  readonly millisecondsPerSeason: number;
  /** The mean time a race weekend took, qualifying included, in microseconds. */
  readonly microsecondsPerWeekend: number;
}

/** Runs `seasons` seed-year seasons from consecutive season seeds, from `firstSeed` on. */
export function seasonSimulationExecTimes(
  seasons: number,
  world: World = loadSeedWorld(),
  firstSeed = 0,
): SeasonTiming {
  const startedAt = performance.now();
  for (let i = 0; i < seasons; i++) {
    simulateSeason(world, SEED_YEAR, createRng((firstSeed + i) >>> 0));
  }
  const milliseconds = performance.now() - startedAt;
  return {
    seasons,
    milliseconds,
    millisecondsPerSeason: milliseconds / seasons,
    microsecondsPerWeekend: (milliseconds * 1000) / (seasons * world.circuits.length),
  };
}
