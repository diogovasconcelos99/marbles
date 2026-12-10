import type { Season } from './domain';
import { simulateRace } from './race';
import { nextGaussian, type Rng } from './rng';
import type { World } from './world';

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

  const teams = rollForm(world.teams);
  const drivers = rollForm(world.drivers);

  const entered = new Set(world.entries.flatMap((e) => [e.driverId, e.teamId]));
  const season: Season = {
    year,
    calendar: world.circuits.map((circuit) => circuit.id),
    entries: world.entries,
    form: { drivers, teams },
    ratings: {
      cars: Object.fromEntries(
        world.teams
          .filter((t) => entered.has(t.id))
          .map((t) => [t.id, { carRating: t.carRating, reliability: t.reliability }]),
      ),
      drivers: Object.fromEntries(
        world.drivers.filter((d) => entered.has(d.id)).map((d) => [d.id, d.skill]),
      ),
    },
    results: [],
  };
  return { season, rng };
}

export function isSeasonComplete(season: Season): boolean {
  return season.results.length >= season.calendar.length;
}

export function runNextRace(world: World, season: Season, rng: Rng): SeasonStep {
  const circuitId = season.calendar[season.results.length];
  if (circuitId === undefined) throw new RangeError('The season is already complete');

  const { entries, form } = season;
  const outcome = simulateRace({ world, entries, form, circuitId, rng });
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
