import { isActive } from '../driver';
import {
  simulateQualifying,
  simulateRace,
  type Circuit,
  type Entry,
  type PlayerStrategy,
} from '../racing';
import { byId, nextGaussian, nextUint32, type Rng } from '../shared';
import type { World } from '../world';
import { type Season } from './schema';

export interface SeasonStep {
  readonly season: Season;
  readonly rng: Rng;
}

/** A race weekend once qualifying has set the grid, before the race. */
export interface RaceWeekend {
  /** The race seed: qualifying, the AI strategies and the race take their randomness from it. */
  readonly seed: number;
  /** The world's own circuit, so its strategy options are worked out once. */
  readonly circuit: Circuit;
  /** Every entry in starting order, from qualifying: index 0 is on pole. */
  readonly grid: readonly Entry[];
  /** The cars that set no time in qualifying: the back of the grid, in grid order. */
  readonly qualifyingFailures: readonly Entry[];
}

/** A season before its first race: the world's grid and calendar, plus freshly rolled form. */
export function createSeason(world: World, year: number, rng: Rng): SeasonStep {
  const rollForm = (items: readonly { readonly id: string }[]) =>
    Object.fromEntries(
      items.map(({ id }) => {
        const draw = nextGaussian(rng);
        rng = draw.rng;
        return [id, draw.value * world.balance.seasonForm];
      }),
    );

  /*
   * Only drivers on the grid get a form, in world order, so retired drivers draw nothing. Cars
   * have no form: a car's pace is its rating alone.
   */
  const enteredDrivers = new Set(world.entries.map((e) => e.driverId));
  const enteredTeams = new Set(world.entries.map((e) => e.teamId));
  const onGrid = world.drivers.filter((d) => enteredDrivers.has(d.id));
  const drivers = rollForm(onGrid);

  const season: Season = {
    year,
    calendar: world.circuits.map((circuit) => circuit.id),
    entries: world.entries.map(({ driverId, teamId }) => ({ driverId, teamId })),
    form: { drivers },
    ratings: {
      cars: Object.fromEntries(
        world.teams
          .filter((t) => enteredTeams.has(t.id))
          .map((t) => [t.id, { carRating: t.carRating, reliability: t.reliability }]),
      ),
      race: Object.fromEntries(onGrid.map((d) => [d.id, d.racePace])),
      qualifying: Object.fromEntries(onGrid.map((d) => [d.id, d.qualifyingPace])),
      freeAgents: Object.fromEntries(
        world.drivers
          .filter((d) => isActive(d) && !enteredDrivers.has(d.id))
          .map((d) => [d.id, { race: d.racePace, qualifying: d.qualifyingPace }]),
      ),
    },
    results: [],
  };
  return { season, rng };
}

/** The team the driver races for this season, or undefined if the driver is not entered. */
export function teamOfDriver(
  season: Pick<Season, 'entries'>,
  driverId: string,
): string | undefined {
  return season.entries.find((entry) => entry.driverId === driverId)?.teamId;
}

/** The team's drivers this season, in entry order. */
export function driversOfTeam(season: Pick<Season, 'entries'>, teamId: string): string[] {
  return season.entries.filter((entry) => entry.teamId === teamId).map((entry) => entry.driverId);
}

/** Every team entered this season, once each, in entry order. */
export function teamsOf(season: Pick<Season, 'entries'>): string[] {
  return [...new Set(season.entries.map((entry) => entry.teamId))];
}

/** Each driver's last season entered among `seasons`, keyed by driver id. */
export function lastSeasonsRaced(seasons: readonly Season[]): Map<string, number> {
  const lastByDriver = new Map<string, number>();
  for (const season of seasons) {
    for (const { driverId } of season.entries) {
      lastByDriver.set(driverId, Math.max(season.year, lastByDriver.get(driverId) ?? season.year));
    }
  }
  return lastByDriver;
}

export function isSeasonComplete(season: Season): boolean {
  return season.results.length >= season.calendar.length;
}

/**
 * The race seed of the next race weekend: one draw from the career's random numbers, as an
 * unsigned 32-bit integer. Qualifying, the strategies and the race take all of their randomness
 * from it, so the career's random numbers move on by exactly this one draw a race, whatever
 * happens in the race.
 */
export function drawRaceSeed(rng: Rng): { readonly seed: number; readonly rng: Rng } {
  const draw = nextUint32(rng);
  return { seed: draw.value, rng: draw.rng };
}

/**
 * The next race weekend of the calendar up to the start of the race: its race seed, then
 * qualifying at its circuit on that seed. The same season and random numbers always give the same
 * weekend, so it can be worked out ahead, to plan the race on its grid, and again when the race
 * runs. Throws once the season is complete, or when the world has no circuit the calendar names.
 */
export function prepareRaceWeekend(
  world: World,
  season: Season,
  rng: Rng,
): { readonly weekend: RaceWeekend; readonly rng: Rng } {
  const circuitId = season.calendar[season.results.length];
  if (circuitId === undefined) throw new RangeError('The season is already complete');
  const circuit = byId(world.circuits, circuitId);
  if (!circuit) throw new RangeError(`The world has no circuit ${circuitId}`);

  const raceSeed = drawRaceSeed(rng);
  const qualifying = simulateQualifying({
    seed: raceSeed.seed,
    balance: world.balance,
    entries: season.entries,
    form: season.form,
    ratings: season.ratings,
  });
  return {
    weekend: {
      seed: raceSeed.seed,
      circuit,
      grid: qualifying.grid,
      qualifyingFailures: qualifying.failures,
    },
    rng: raceSeed.rng,
  };
}

/**
 * The next race weekend of the calendar: `prepareRaceWeekend`, then the race on its grid, with the
 * player's car on the player's plan if one is given and on its AI strategy otherwise. Throws as
 * `prepareRaceWeekend` and `simulateRace` do.
 */
export function runNextRace(
  world: World,
  season: Season,
  rng: Rng,
  playerStrategy?: PlayerStrategy,
): SeasonStep {
  const prepared = prepareRaceWeekend(world, season, rng);
  /* The world's own balance, so each circuit's strategy options are worked out once. */
  const result = simulateRace({
    ...prepared.weekend,
    balance: world.balance,
    entries: season.entries,
    form: season.form,
    ratings: season.ratings,
    playerStrategy,
  });
  return { season: { ...season, results: [...season.results, result] }, rng: prepared.rng };
}

/** A whole season, from form roll to last race. Standings derive from its results. */
export function simulateSeason(world: World, year: number, rng: Rng): SeasonStep {
  let step = createSeason(world, year, rng);
  while (!isSeasonComplete(step.season)) {
    step = runNextRace(world, step.season, step.rng);
  }
  return step;
}
