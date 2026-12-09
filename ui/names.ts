import type { Career } from '../engine';

/** Name lookups for one career's own copy of the world. Unknown ids fall back to the id. */
export function namesOf({ world, season }: Pick<Career, 'world' | 'season'>) {
  const find = (items: readonly { id: string; name: string }[], id: string) =>
    items.find((item) => item.id === id)?.name ?? id;
  return {
    driver: (id: string) => find(world.drivers, id),
    team: (id: string) => find(world.teams, id),
    circuit: (id: string) => find(world.circuits, id),
    circuitCountry: (id: string) => world.circuits.find((c) => c.id === id)?.country ?? '',
    /** Name of the team the driver races for this season. */
    teamOfDriver: (driverId: string) => {
      const teamId = season.entries.find((entry) => entry.driverId === driverId)?.teamId;
      return teamId === undefined ? '' : find(world.teams, teamId);
    },
  };
}
