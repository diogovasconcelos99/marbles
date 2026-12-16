/**
 * The world: the static data a season is built from (teams, drivers, circuits, the grid's seats,
 * balance, points and names), with the cross-reference checks between its parts. The world is the
 * aggregate the career evolves from one season to the next.
 */
import { z } from 'zod';
import { driverSchema, isProspect, nationalitySchema } from '../driver';
import { seatSchema } from '../market';
import { circuitSchema, pointsSchema } from '../racing';
import { byId, issueReporter } from '../shared';
import { teamSchema } from '../team';
import { balanceSchema } from './balance';

export const worldSchema = z
  .strictObject({
    teams: z.array(teamSchema).min(1).readonly(),
    drivers: z.array(driverSchema).min(1).readonly(),
    circuits: z.array(circuitSchema).min(1).readonly(),
    /**
     * The grid line-up for the next season to be created, with each seat's contract. Active
     * drivers missing from it are free agents.
     */
    entries: z.array(seatSchema).min(1).readonly(),
    balance: balanceSchema,
    points: pointsSchema,
    /** Rookies get a nationality, weighted, and a first name and surname from it. */
    nationalities: z.array(nationalitySchema).min(1).readonly(),
  })
  .superRefine((world, ctx) => {
    const report = issueReporter(ctx);

    const uniqueIds = (key: 'teams' | 'drivers' | 'circuits') => {
      const ids = new Set(world[key].map((item) => item.id));
      if (ids.size !== world[key].length) report('Duplicate id', [key]);
      return ids;
    };
    const teamIds = uniqueIds('teams');
    const driverIds = uniqueIds('drivers');
    uniqueIds('circuits');

    const entered = new Set<string>();
    world.entries.forEach(({ driverId, teamId, contractUntil }, index) => {
      if (!driverIds.has(driverId)) report('Unknown driver', ['entries', index, 'driverId']);
      if (!teamIds.has(teamId)) report('Unknown team', ['entries', index, 'teamId']);
      if (entered.has(driverId)) report('Driver entered twice', ['entries', index, 'driverId']);
      /*
       * A retired driver keeps a seat only until the winter opens it, and only on a contract that
       * ends with their last season, as after the player retires by choice.
       */
      const driver = byId(world.drivers, driverId);
      const retiredAfter = driver?.retiredAfter;
      if (retiredAfter !== undefined && contractUntil > retiredAfter) {
        report('Retired driver entered', ['entries', index, 'driverId']);
      }
      if (driver && isProspect(driver)) {
        report('A prospect holds a seat without a debut year', ['entries', index, 'driverId']);
      }
      entered.add(driverId);
    });
  })
  .readonly();

export type World = z.infer<typeof worldSchema>;
