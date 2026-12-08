import type { Entry, RaceResult, Season } from './domain';
import { nextFloat, type Rng } from './rng';
import type { World } from './world';

export interface RaceInput {
  readonly world: World;
  readonly entries: Season['entries'];
  readonly form: Season['form'];
  readonly circuitId: string;
  readonly rng: Rng;
}

export interface RaceOutcome {
  readonly result: RaceResult;
  readonly rng: Rng;
}

/**
 * Approximately standard normal (Irwin-Hall: 12 uniforms minus 6). It uses only addition, so a
 * seed plays out identically everywhere; `Math.log` and `Math.cos` may differ between engines.
 */
function nextGaussian(rng: Rng): { value: number; rng: Rng } {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const draw = nextFloat(rng);
    sum += draw.value;
    rng = draw.rng;
  }
  return { value: sum - 6, rng };
}

function byId<T extends { readonly id: string }>(items: readonly T[], id: string): T {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new RangeError(`Unknown id: ${id}`);
  return item;
}

/**
 * Pace = weighted car rating and driver skill (each with its season form) plus noise. A separate
 * reliability roll decides who finishes. Every car consumes the same number of draws, so one
 * car's retirement does not shift the randomness of the others.
 */
export function simulateRace({ world, entries, form, circuitId, rng }: RaceInput): RaceOutcome {
  const { weights, raceNoise } = world.balance;
  const finishers: { entry: Entry; pace: number }[] = [];
  const retired: Entry[] = [];

  for (const entry of entries) {
    const team = byId(world.teams, entry.teamId);
    const driver = byId(world.drivers, entry.driverId);

    const noise = nextGaussian(rng);
    const reliability = nextFloat(noise.rng);
    rng = reliability.rng;

    if (reliability.value >= team.reliability) {
      retired.push(entry);
      continue;
    }

    const pace =
      weights.car * (team.carRating + (form.teams[team.id] ?? 0)) +
      weights.driver * (driver.skill + (form.drivers[driver.id] ?? 0)) +
      raceNoise * noise.value;
    finishers.push({ entry, pace });
  }

  const classified = finishers.sort((a, b) => b.pace - a.pace).map(({ entry }) => entry);
  return { result: { circuitId, classified, retired }, rng };
}
