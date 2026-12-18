/**
 * Usage: npm run bench:race -- [--races 23000]
 *
 * Times the race state (see raceSimulationExecTimes.ts) and projects what 10,000 seasons of the seed
 * calendar would take, against the budget of 250 µs a race.
 */
import { parseArgs } from 'node:util';
import { loadSeedWorld } from '../engine';
import { raceSimulationExecTimes } from './raceSimulationExecTimes';

const BUDGET_IN_MICROSECONDS_PER_RACE = 250;
const BALANCE_RUN_SEASONS = 10_000;

const { values } = parseArgs({ options: { races: { type: 'string', default: '23000' } } });
const races = Number(values.races);
if (!Number.isInteger(races) || races < 1)
  throw new RangeError('--races must be a positive integer');

const world = loadSeedWorld();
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
