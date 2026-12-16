/**
 * Retirement between seasons. After each season every active driver may retire, on the grid or
 * off it, with a chance that grows with their age that season and shrinks the better they are
 * than that season's grid, judged by overall pace (race and qualifying pace averaged). Drivers
 * without a seat for too long also retire, but the market decides that. The player's driver follows
 * the same rules. Retired drivers stay in the world, marked with the
 * last season they raced, so history keeps their names. The chances live under `retirement` in
 * the balance data.
 */
import { type Season } from '../season';
import { average, nextFloat, portablePow2, squaredRamp, type Rng } from '../shared';
import type { World } from '../world';
import { ageIn } from './ageing';
import type { RetirementBalance } from './balance';
import { isActive, isProspect, overallPace, type Driver } from './schema';

/**
 * The chance a driver retires after a season raced at `age` with this overall pace, against the
 * grid's average overall pace that season. The age's base chance follows a parabola from
 * `fromAge`; each `skillHalvingGap` points above the average halves it and each below doubles it,
 * up to `maxChance`. From `alwaysFromAge` on, the driver always retires.
 */
export function retirementChance(
  retirement: RetirementBalance,
  age: number,
  pace: number,
  gridAveragePace: number,
): number {
  const { fromAge, referenceAge, chanceAtReferenceAge, alwaysFromAge } = retirement;
  if (age >= alwaysFromAge) return 1;
  if (age <= fromAge) return 0;
  const baseChance = squaredRamp(age, fromAge, referenceAge, chanceAtReferenceAge);
  const skillFactor = portablePow2((gridAveragePace - pace) / retirement.skillHalvingGap);
  return Math.min(retirement.maxChance, baseChance * skillFactor);
}

export interface Retirements {
  /** The world with the retired drivers marked. */
  readonly world: World;
  /** The drivers who retired: entered drivers in entry order, then free agents in world order. */
  readonly retiredDriverIds: readonly string[];
  readonly rng: Rng;
}

/**
 * Decides who retires after `season`, which must be complete. Every active driver draws once,
 * whatever their chance, so one driver's chance never shifts the draws of the others: first the
 * entered drivers in entry order, with the ages and paces the season was raced with, then the free
 * agents in world order, with their ages that season and current paces. Everyone who retires gets
 * `season` as `retiredAfter`, free agents who sat it out included. A prospect, who has never
 * raced, cannot retire this way and only draws so the stream stays aligned. A free agent who
 * debuted before the career and has not raced in it can retire like anyone else.
 */
export function retireDrivers(world: World, season: Season, rng: Rng): Retirements {
  const { retirement } = world.balance;
  const racedPaceOf = (driverId: string) => {
    const racePace = season.ratings.race[driverId];
    const qualifyingPace = season.ratings.qualifying[driverId];
    if (racePace === undefined || qualifyingPace === undefined) {
      throw new RangeError(`No ratings for ${driverId} in ${season.year}`);
    }
    return overallPace({ racePace, qualifyingPace });
  };
  const gridAveragePace = average(season.entries.map(({ driverId }) => racedPaceOf(driverId)));
  const entered = new Set(season.entries.map(({ driverId }) => driverId));
  const freeAgents = world.drivers.filter((d) => isActive(d) && !entered.has(d.id));

  const driversById = new Map(world.drivers.map((d) => [d.id, d]));

  const retiredIds = new Set<string>();
  const roll = (driver: Driver, pace: number) => {
    const chance = retirementChance(retirement, ageIn(driver, season.year), pace, gridAveragePace);
    const draw = nextFloat(rng);
    rng = draw.rng;
    if (draw.value < chance && !isProspect(driver)) retiredIds.add(driver.id);
  };

  for (const { driverId } of season.entries) {
    const driver = driversById.get(driverId);
    if (!driver || !isActive(driver)) continue;
    roll(driver, racedPaceOf(driverId));
  }
  for (const driver of freeAgents) {
    roll(driver, overallPace(driver));
  }

  const drivers = world.drivers.map((driver) => {
    if (!retiredIds.has(driver.id)) return driver;
    return { ...driver, retiredAfter: season.year, retirementReason: 'age' as const };
  });
  return { world: { ...world, drivers }, retiredDriverIds: [...retiredIds], rng };
}
