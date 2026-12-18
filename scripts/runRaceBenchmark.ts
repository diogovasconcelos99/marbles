/**
 * Usage: npm run bench:race -- [--races 23000 | --seasons 300]
 *
 * Times the race state (see raceSimulationExecTimes.ts) and projects what 10,000 seasons of the seed
 * calendar would take, against the budget of 250 µs a race. With --seasons, times that many whole
 * seasons instead (qualifying, the AI strategies and the race of every round) and projects the
 * same 10,000 seasons from them.
 */
import { parseArgs } from 'node:util';
import { loadSeedWorld, type World } from '../engine';
import { raceSimulationExecTimes, seasonSimulationExecTimes } from './raceSimulationExecTimes';

const BUDGET_IN_MICROSECONDS_PER_RACE = 250;
const BALANCE_RUN_SEASONS = 10_000;

const { values } = parseArgs({
  options: { races: { type: 'string', default: '23000' }, seasons: { type: 'string' } },
});
const world = loadSeedWorld();

if (values.seasons === undefined) {
  benchRaces(positiveInteger(values.races, '--races'), world);
} else {
  benchSeasons(positiveInteger(values.seasons, '--seasons'), world);
}

function benchRaces(races: number, world: World) {
  /* A short run first, so the timed one runs on optimised code. */
  raceSimulationExecTimes(Math.min(races, 500), world);
  const { carLaps, milliseconds, microsecondsPerRace } = raceSimulationExecTimes(races, world);
  const balanceRunSeconds =
    (microsecondsPerRace * world.circuits.length * BALANCE_RUN_SEASONS) / 1_000_000;

  console.log(`${races} races, ${carLaps} car laps in ${(milliseconds / 1000).toFixed(1)} s`);
  console.log(
    `${microsecondsPerRace.toFixed(0)} µs a race (budget ${BUDGET_IN_MICROSECONDS_PER_RACE}), ` +
      `${((milliseconds * 1_000_000) / carLaps).toFixed(0)} ns a car lap`,
  );
  console.log(
    `${BALANCE_RUN_SEASONS} seasons of ${world.circuits.length} races: about ${balanceRunSeconds.toFixed(0)} s`,
  );
}

function benchSeasons(seasons: number, world: World) {
  /* A short run first, so the timed one runs on optimised code, on seeds of its own. */
  seasonSimulationExecTimes(Math.min(seasons, 20), world, 1_000_000);
  const { milliseconds, millisecondsPerSeason, microsecondsPerWeekend } = seasonSimulationExecTimes(
    seasons,
    world,
  );
  const balanceRunSeconds = (millisecondsPerSeason * BALANCE_RUN_SEASONS) / 1000;

  console.log(`${seasons} seasons in ${(milliseconds / 1000).toFixed(1)} s`);
  console.log(
    `${millisecondsPerSeason.toFixed(2)} ms a season, ` +
      `${microsecondsPerWeekend.toFixed(0)} µs a race weekend (qualifying, strategies and race)`,
  );
  console.log(`${BALANCE_RUN_SEASONS} seasons: about ${balanceRunSeconds.toFixed(0)} s`);
}

function positiveInteger(value: string | undefined, flag: string): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    throw new RangeError(`${flag} must be a positive integer`);
  }
  return number;
}
