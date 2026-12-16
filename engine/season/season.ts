import { isActive } from '../driver';
import { simulateQualifying, simulateRace } from '../racing';
import { nextGaussian, type Rng } from '../shared';
import type { World } from '../world';
import { type Season } from './schema';

export interface SeasonStep {
  readonly season: Season;
  readonly rng: Rng;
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
   * Only drivers on the grid get a form, in world order, so retired drivers draw nothing. Driver
   * and team ids are kept apart, so a driver can never share an id with a team's car.
   */
  const enteredDrivers = new Set(world.entries.map((e) => e.driverId));
  const enteredTeams = new Set(world.entries.map((e) => e.teamId));
  const onGrid = world.drivers.filter((d) => enteredDrivers.has(d.id));
  const teams = rollForm(world.teams);
  const drivers = rollForm(onGrid);

  const season: Season = {
    year,
    calendar: world.circuits.map((circuit) => circuit.id),
    entries: world.entries.map(({ driverId, teamId }) => ({ driverId, teamId })),
    form: { drivers, teams },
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

export function runNextRace(world: World, season: Season, rng: Rng): SeasonStep {
  const circuitId = season.calendar[season.results.length];
  if (circuitId === undefined) throw new RangeError('The season is already complete');

  const session = {
    balance: world.balance,
    entries: season.entries,
    form: season.form,
    ratings: season.ratings,
  };
  const qualifying = simulateQualifying({ ...session, rng });
  const outcome = simulateRace({
    ...session,
    circuitId,
    grid: qualifying.grid,
    qualifyingFailures: qualifying.failures,
    rng: qualifying.rng,
  });
  return {
    season: { ...season, results: [...season.results, outcome.result] },
    rng: outcome.rng,
  };
}

/** A whole season, from form roll to last race. Standings derive from its results. */
export function simulateSeason(world: World, year: number, rng: Rng): SeasonStep {
  let step = createSeason(world, year, rng);
  while (!isSeasonComplete(step.season)) {
    step = runNextRace(world, step.season, step.rng);
  }
  return step;
}
