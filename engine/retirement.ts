/**
 * Retirement between seasons. After each season every active AI driver may retire, on the grid or
 * off it, with a chance that grows with their age that season and shrinks the better they are
 * than that season's grid, judged by overall pace (race and qualifying pace averaged). Drivers
 * without a seat for too long also retire, but the market decides that.
 * The player's driver never retires at random. Retired drivers stay in the world, marked with the
 * last season they raced, so history keeps their names. The chances live under `retirement` in
 * the balance data.
 */
import { ageIn } from './ageing';
import { isActive, overallPace, type Driver, type Season } from './domain';
import { average, squaredRamp } from './math';
import { nextFloat, type Rng } from './rng';
import type { Balance, World } from './world';

/**
 * The chance a driver retires after a season raced at `age` with this overall pace, against the
 * grid's average overall pace that season. The age's base chance follows a parabola from
 * `fromAge`; each `skillHalvingGap` points above the average halves it and each below doubles it,
 * up to `maxChance`. From `alwaysFromAge` on, the driver always retires.
 */
export function retirementChance(
  retirement: Balance['retirement'],
  age: number,
  pace: number,
  gridAveragePace: number,
): number {
  const { fromAge, referenceAge, chanceAtReferenceAge, alwaysFromAge } = retirement;
  if (age >= alwaysFromAge) return 1;
  if (age <= fromAge) return 0;
  const baseChance = squaredRamp(age, fromAge, referenceAge, chanceAtReferenceAge);
  const skillFactor = 2 ** ((gridAveragePace - pace) / retirement.skillHalvingGap);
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
 * Decides who retires after `season`, which must be complete and the latest in `lastSeasonRaced`. Every active driver except the
 * player draws once, whatever their chance, so one driver's chance never shifts the draws of the
 * others: first the entered drivers in entry order, with the ages and paces the season was raced
 * with, then the free agents in world order, with their ages that season and current paces.
 * A free agent who retires keeps the last season they raced as `retiredAfter`; a prospect who has
 * never raced cannot retire this way and only draws so the stream stays aligned.
 */
export function retireDrivers(
  world: World,
  season: Season,
  playerDriverId: string,
  rng: Rng,
  /** Every driver's last season raced, as `lastSeasonsRaced` gives it. */
  lastSeasonRaced: ReadonlyMap<string, number>,
): Retirements {
  const { retirement } = world.balance;
  const racedPaceOf = (driverId: string) =>
    overallPace({
      racePace: season.ratings.race[driverId] ?? 0,
      qualifyingPace: season.ratings.qualifying[driverId] ?? 0,
    });
  const gridAveragePace = average(season.entries.map(({ driverId }) => racedPaceOf(driverId)));
  const entered = new Set(season.entries.map(({ driverId }) => driverId));
  const freeAgents = world.drivers.filter((d) => isActive(d) && !entered.has(d.id));

  const retiredAfterById = new Map<string, number>();
  const roll = (driver: Driver, pace: number, retiredAfter: number | undefined) => {
    const chance = retirementChance(retirement, ageIn(driver, season.year), pace, gridAveragePace);
    const draw = nextFloat(rng);
    rng = draw.rng;
    if (draw.value < chance && retiredAfter !== undefined) {
      retiredAfterById.set(driver.id, retiredAfter);
    }
  };

  for (const { driverId } of season.entries) {
    if (driverId === playerDriverId) continue;
    const driver = world.drivers.find((d) => d.id === driverId);
    if (!driver || !isActive(driver)) continue;
    roll(driver, racedPaceOf(driverId), season.year);
  }
  for (const driver of freeAgents) {
    if (driver.id === playerDriverId) continue;
    roll(driver, overallPace(driver), lastSeasonRaced.get(driver.id));
  }

  const drivers = world.drivers.map((driver) => {
    const retiredAfter = retiredAfterById.get(driver.id);
    return retiredAfter === undefined
      ? driver
      : { ...driver, retiredAfter, retirementReason: 'age' as const };
  });
  return { world: { ...world, drivers }, retiredDriverIds: [...retiredAfterById.keys()], rng };
}
