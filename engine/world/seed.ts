import balance from './data/balance.json';
import circuits from './data/circuits.json';
import drivers from './data/drivers.json';
import entries from './data/entries.json';
import nationalities from './data/names.json';
import points from './data/points.json';
import teams from './data/teams.json';
import { worldSchema, type World } from './world';

export const SEED_YEAR = 2026;

/** The default world, based on the 2026 season. Ratings are subjective estimates. Throws if the JSON data is invalid. */
export function loadSeedWorld(): World {
  return worldSchema.parse({
    teams,
    drivers,
    circuits,
    entries,
    balance,
    points,
    nationalities,
  });
}
