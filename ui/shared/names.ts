import { byId, teamOfDriver, type Career } from '../../engine';

/** The name of the item with this id, or the id itself if there is none. */
export function nameOf(
  items: readonly { readonly id: string; readonly name: string }[],
  id: string,
): string {
  return byId(items, id)?.name ?? id;
}

/** Name lookups for one career's own copy of the world. Unknown ids fall back to the id. */
export function namesOf({ world, season }: Pick<Career, 'world' | 'season'>) {
  return {
    driver: (id: string) => nameOf(world.drivers, id),
    team: (id: string) => nameOf(world.teams, id),
    circuit: (id: string) => nameOf(world.circuits, id),
    circuitCountry: (id: string) => byId(world.circuits, id)?.country ?? '',
    /** Name of the team the driver races for this season. */
    teamOfDriver: (driverId: string) => {
      const teamId = teamOfDriver(season, driverId);
      return teamId === undefined ? '' : nameOf(world.teams, teamId);
    },
  };
}
