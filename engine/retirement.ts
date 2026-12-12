/**
 * Retirement between seasons. After each season every AI driver may retire, with a chance that
 * grows with the age they raced it at and shrinks the better they were than that season's grid,
 * judged by overall pace (race and qualifying pace averaged).
 * The player's driver never retires at random. Retired drivers stay in the world, marked with the
 * last season they raced, so history keeps their names. The chances live under `retirement` in
 * the balance data.
 */
import { ageIn } from './ageing';
import { isActive, overallPace, type Season } from './domain';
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
  /** The drivers who retired, in the season's entry order. */
  readonly retiredDriverIds: readonly string[];
  readonly rng: Rng;
}

/**
 * Decides who retires after `season`, which must be complete. Every entered driver except the
 * player draws once, in entry order, whatever their chance, so one driver's chance never shifts
 * the draws of the others. Ages and paces are the ones the season was raced with.
 */
export function retireDrivers(
  world: World,
  season: Season,
  playerDriverId: string,
  rng: Rng,
): Retirements {
  const { retirement } = world.balance;
  const paceOf = (driverId: string) =>
    overallPace({
      racePace: season.ratings.race[driverId] ?? 0,
      qualifyingPace: season.ratings.qualifying[driverId] ?? 0,
    });
  const gridAveragePace = average(season.entries.map(({ driverId }) => paceOf(driverId)));

  const retiredDriverIds: string[] = [];
  for (const { driverId } of season.entries) {
    if (driverId === playerDriverId) continue;
    const driver = world.drivers.find((d) => d.id === driverId);
    if (!driver || !isActive(driver)) continue;

    const chance = retirementChance(
      retirement,
      ageIn(driver, season.year),
      paceOf(driverId),
      gridAveragePace,
    );
    const draw = nextFloat(rng);
    rng = draw.rng;
    if (draw.value < chance) retiredDriverIds.push(driverId);
  }

  const retired = new Set(retiredDriverIds);
  const drivers = world.drivers.map((driver) =>
    retired.has(driver.id) ? { ...driver, retiredAfter: season.year } : driver,
  );
  return { world: { ...world, drivers }, retiredDriverIds, rng };
}
