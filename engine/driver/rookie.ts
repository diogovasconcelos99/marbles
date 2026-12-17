/**
 * New drivers. Each winter prospects join the free-agent pool, and the market decides whether a
 * team signs them; the season they first race is their debut. A prospect gets a nationality,
 * weighted by the data, a first name and surname from it, an age and a race pace on arrival, and
 * from then on ages like everyone else. The tuning lives under `rookies` in the balance data and
 * the names under `nationalities`.
 */
import {
  clampRating,
  nextFloat,
  nextGaussian,
  nextInt,
  nextWeightedIndex,
  type Rng,
} from '../shared';
import type { World } from '../world';
import type { RookieBalance } from './balance';
import { type Driver } from './schema';

/**
 * A kebab-case id for `name` that is not in `takenIds`: accents dropped, every other run of
 * characters that are not letters or digits turned into a dash, then -2, -3 and so on while it
 * clashes. Two rookies can share a name, never an id.
 */
export function driverIdFor(name: string, takenIds: ReadonlySet<string>): string {
  const base = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (base === '') throw new RangeError(`Cannot make an id from the name: ${name}`);
  if (!takenIds.has(base)) return base;
  for (let suffix = 2; ; suffix++) {
    const id = `${base}-${suffix}`;
    if (!takenIds.has(id)) return id;
  }
}

/**
 * The relative odds of a rookie arriving at `age`: 1 at `youngestAge`, rising in a straight line to
 * `oldestAgeOdds` at `oldestAge`, and 0 outside that range.
 */
export function arrivalAgeOdds(rookies: RookieBalance, age: number): number {
  const { youngestAge, oldestAge, oldestAgeOdds } = rookies;
  if (age < youngestAge || age > oldestAge) return 0;
  if (oldestAge === youngestAge) return 1;
  return 1 + ((oldestAgeOdds - 1) * (age - youngestAge)) / (oldestAge - youngestAge);
}

/** One of `items`, each equally likely. */
function pick<T>(items: readonly T[], rng: Rng): { value: T; rng: Rng } {
  const draw = nextInt(rng, 0, items.length);
  const value = items[draw.value];
  if (value === undefined) throw new RangeError('Cannot pick from no items');
  return { value, rng: draw.rng };
}

/**
 * A new prospect who can first be signed for the season raced in `year`, with an id not in
 * `takenIds`. Draws, in order: nationality, first name, surname, age, race pace and the
 * qualifying offset.
 */
export function createProspect(
  world: World,
  year: number,
  takenIds: ReadonlySet<string>,
  rng: Rng,
): { driver: Driver; rng: Rng } {
  const { rookies } = world.balance;
  const {
    youngestAge,
    oldestAge,
    racePaceAverage,
    racePaceSpread,
    maxRacePace,
    qualifyingPaceOffset,
  } = rookies;
  const ages = Array.from({ length: oldestAge - youngestAge + 1 }, (_, i) => youngestAge + i);

  const nationalityDraw = nextWeightedIndex(
    rng,
    world.nationalities.map(({ weight }) => weight),
  );
  const nationality = world.nationalities[nationalityDraw.value];
  if (!nationality) throw new RangeError('The world has no nationalities');
  const firstName = pick(nationality.firstNames, nationalityDraw.rng);
  const surname = pick(nationality.surnames, firstName.rng);

  const ageDraw = nextWeightedIndex(
    surname.rng,
    ages.map((age) => arrivalAgeOdds(rookies, age)),
  );
  const age = ages[ageDraw.value] ?? youngestAge;

  const paceDraw = nextGaussian(ageDraw.rng);
  const racePace = clampRating(
    Math.min(racePaceAverage + paceDraw.value * racePaceSpread, maxRacePace),
  );
  const offsetDraw = nextFloat(paceDraw.rng);
  const qualifyingPace = clampRating(racePace + (offsetDraw.value * 2 - 1) * qualifyingPaceOffset);

  const name = `${firstName.value} ${surname.value}`;
  return {
    driver: {
      id: driverIdFor(name, takenIds),
      name,
      nationality: nationality.nationality,
      birthYear: year - age,
      prospectSince: year,
      racePace,
      qualifyingPace,
    },
    rng: offsetDraw.rng,
  };
}
