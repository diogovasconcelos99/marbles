/** Qualifying: one flying lap for every car, which sets the grid. */
import type { Season } from '../season';
import { createRng, nextFloat, nextGaussian } from '../shared';
import type { RaceBalance } from './balance';
import { carAndDriverPace, carRatingsOf } from './pace';
import type { Entry } from './schema';

export interface QualifyingInput {
  /** The race seed, an unsigned 32-bit integer: qualifying takes its first draws. */
  readonly seed: number;
  readonly balance: RaceBalance;
  readonly entries: Season['entries'];
  readonly form: Season['form'];
  /** The ratings the season is raced with. */
  readonly ratings: Season['ratings'];
}

export interface QualifyingOutcome {
  /** Every entry in starting order: index 0 is on pole. Cars without a time start last. */
  readonly grid: readonly Entry[];
  /** The cars that failed and set no time: the back of the grid, in grid order. */
  readonly failures: readonly Entry[];
}

interface QualifyingLap {
  readonly entry: Entry;
  readonly pace: number;
  /** Whether the car set a time, without a failure. */
  readonly setATime: boolean;
}

/**
 * One qualifying session: each car's qualifying pace plus noise, fastest on pole. A car can fail
 * to set a time, with its race failure chance scaled by `qualifyingFailureShare`. Those start at
 * the back, in the order of the pace they would have set.
 *
 * The draws come from the start of the race seed, one car after another in entry order, each car
 * taking `QUALIFYING_DRAWS_PER_CAR` of them (see weekendDraws.ts) whether it fails or not, so one
 * car's failure does not shift the randomness of the others.
 */
export function simulateQualifying(input: QualifyingInput): QualifyingOutcome {
  const { seed, balance, entries, form, ratings } = input;
  let rng = createRng(seed);
  const laps = entries.map((entry): QualifyingLap => {
    const pace = carAndDriverPace(balance.weights, { form, ratings }, entry, 'qualifying');
    const { reliability } = carRatingsOf(ratings, entry.teamId);
    const failureChance = (1 - reliability) * balance.qualifyingFailureShare;

    const noiseDraw = nextGaussian(rng);
    const failureRoll = nextFloat(noiseDraw.rng);
    rng = failureRoll.rng;

    return {
      entry,
      pace: pace + balance.qualifyingNoise * noiseDraw.value,
      setATime: failureRoll.value >= failureChance,
    };
  });

  const failures = fastestFirst(laps.filter((lap) => !lap.setATime));
  const grid = [...fastestFirst(laps.filter((lap) => lap.setATime)), ...failures];
  return { grid, failures };
}

/* The entries of these laps, fastest lap first. */
function fastestFirst(laps: readonly QualifyingLap[]): Entry[] {
  return [...laps].sort((a, b) => b.pace - a.pace).map(({ entry }) => entry);
}
