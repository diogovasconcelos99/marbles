/**
 * Times the race state on the seed world: races run lap by lap to the flag, every car on the
 * same one-stop strategy (medium, then hard at half distance) until the AI strategies exist.
 * `npm run bench:race` reports it, and tests/raceState.performance.test.ts guards it.
 */
import { loadSeedWorld, type World } from '../engine';
import { createRace, isRaceFinished, stepLap, type Strategy } from '../engine/racing';
import { createSeason } from '../engine/season';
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
    const strategy: Strategy = {
      startingCompound: 'medium',
      stops: [{ lap: Math.floor(circuit.laps / 2), compound: 'hard' }],
    };
    let race = createRace({
      seed: raceNumber,
      circuit,
      grid: entries,
      strategies: Object.fromEntries(entries.map(({ driverId }) => [driverId, strategy])),
      balance: world.balance,
      form,
      ratings,
    });
    while (!isRaceFinished(race)) {
      race = stepLap(race, world.balance);
      carLaps += race.cars.filter((car) => car.retiredOnLap === null).length;
    }
  }
  const milliseconds = performance.now() - startedAt;
  return { races, carLaps, milliseconds, microsecondsPerRace: (milliseconds * 1000) / races };
}
