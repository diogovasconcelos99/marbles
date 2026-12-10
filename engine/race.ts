import type { Entry, RaceResult, Season } from './domain';
import { nextFloat, nextGaussian, type Rng } from './rng';
import type { Balance } from './world';

export interface RaceInput {
  readonly balance: Balance;
  readonly entries: Season['entries'];
  readonly form: Season['form'];
  /** The ratings the season is raced with. */
  readonly ratings: Season['ratings'];
  readonly circuitId: string;
  readonly rng: Rng;
}

export interface RaceOutcome {
  readonly result: RaceResult;
  readonly rng: Rng;
}

type PaceInputs = Pick<Season, 'form' | 'ratings'>;

/**
 * A car's pace before race noise and reliability: the weighted car rating and driver skill, each
 * with its season form. The race model and the expected positions both use this, so they agree.
 */
export function basePace(
  weights: Balance['weights'],
  { form, ratings }: PaceInputs,
  { driverId, teamId }: Entry,
): number {
  const car = ratings.cars[teamId];
  const skill = ratings.drivers[driverId];
  if (car === undefined || skill === undefined) {
    throw new RangeError(`No ratings for ${driverId} at ${teamId}`);
  }
  return (
    weights.car * (car.carRating + (form.teams[teamId] ?? 0)) +
    weights.driver * (skill + (form.drivers[driverId] ?? 0))
  );
}

/**
 * Pace = base pace plus noise. A separate reliability roll decides who finishes. Every car
 * consumes the same number of draws, so one car's retirement does not shift the randomness of
 * the others.
 */
export function simulateRace({
  balance,
  entries,
  form,
  ratings,
  circuitId,
  rng,
}: RaceInput): RaceOutcome {
  const finishers: { entry: Entry; pace: number }[] = [];
  const retired: Entry[] = [];

  for (const entry of entries) {
    const pace = basePace(balance.weights, { form, ratings }, entry);
    const reliability = ratings.cars[entry.teamId]?.reliability ?? 0;

    const noise = nextGaussian(rng);
    const reliabilityRoll = nextFloat(noise.rng);
    rng = reliabilityRoll.rng;

    if (reliabilityRoll.value >= reliability) {
      retired.push(entry);
      continue;
    }
    finishers.push({ entry, pace: pace + balance.raceNoise * noise.value });
  }

  const classified = finishers.sort((a, b) => b.pace - a.pace).map(({ entry }) => entry);
  return { result: { circuitId, classified, retired }, rng };
}
