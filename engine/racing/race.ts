import type { Season } from '../season';
import { nextFloat, nextGaussian, type Rng } from '../shared';
import type { RaceBalance } from './balance';
import type { Entry, RaceResult } from './schema';

/** The two sessions of a race weekend. Drivers have a pace rating for each. */
export type Session = 'qualifying' | 'race';

export interface SessionInput {
  readonly balance: RaceBalance;
  readonly entries: Season['entries'];
  readonly form: Season['form'];
  /** The ratings the season is raced with. */
  readonly ratings: Season['ratings'];
  readonly rng: Rng;
}

export interface QualifyingOutcome {
  /** Every entry in starting order: index 0 is on pole. Cars without a time start last. */
  readonly grid: readonly Entry[];
  /** The cars that failed and set no time: the back of the grid, in grid order. */
  readonly failures: readonly Entry[];
  readonly rng: Rng;
}

export interface RaceInput extends SessionInput {
  readonly circuitId: string;
  /** Every entry in starting order, from qualifying. */
  readonly grid: readonly Entry[];
  /** The cars that set no time in qualifying, recorded in the result. */
  readonly qualifyingFailures: readonly Entry[];
}

export interface RaceOutcome {
  readonly result: RaceResult;
  readonly rng: Rng;
}

type PaceInputs = Pick<Season, 'form' | 'ratings'>;

/**
 * A car's pace in a session before noise and reliability: the weighted car rating and the
 * driver's pace for that session, each with its season form. Qualifying, the race and the
 * expected positions all use this, so they agree.
 */
export function carAndDriverPace(
  weights: RaceBalance['weights'],
  { form, ratings }: PaceInputs,
  { driverId, teamId }: Entry,
  session: Session,
): number {
  const car = carRatingsOf(ratings, teamId);
  const driverPace = ratings[session][driverId];
  if (driverPace === undefined) throw new RangeError(`No ratings for ${driverId} at ${teamId}`);
  return (
    weights.car * (car.carRating + (form.teams[teamId] ?? 0)) +
    weights.driver * (driverPace + (form.drivers[driverId] ?? 0))
  );
}

/* The car's ratings this season. Throws when there are none, which a valid season never lacks. */
function carRatingsOf(ratings: PaceInputs['ratings'], teamId: string) {
  const car = ratings.cars[teamId];
  if (car === undefined) throw new RangeError(`No car ratings for ${teamId}`);
  return car;
}

interface RolledCar {
  readonly entry: Entry;
  readonly pace: number;
  /** Whether the car ran without a failure. */
  readonly ran: boolean;
}

/**
 * Rolls each car's pace and reliability for a session, in the order given. Every car consumes
 * the same number of draws, so one car's failure does not shift the randomness of the others.
 */
function rollSession(
  { balance, form, ratings }: Omit<SessionInput, 'entries' | 'rng'>,
  cars: readonly Entry[],
  session: Session,
  rng: Rng,
): { cars: RolledCar[]; rng: Rng } {
  const noise = session === 'race' ? balance.raceNoise : balance.qualifyingNoise;
  const failureShare = session === 'race' ? 1 : balance.qualifyingFailureShare;

  const rolled = cars.map((entry): RolledCar => {
    const pace = carAndDriverPace(balance.weights, { form, ratings }, entry, session);
    const { reliability } = carRatingsOf(ratings, entry.teamId);
    const failureChance = (1 - reliability) * failureShare;

    const noiseDraw = nextGaussian(rng);
    const reliabilityRoll = nextFloat(noiseDraw.rng);
    rng = reliabilityRoll.rng;

    return {
      entry,
      pace: pace + noise * noiseDraw.value,
      ran: reliabilityRoll.value >= failureChance,
    };
  });
  return { cars: rolled, rng };
}

const fastestFirst = (cars: readonly RolledCar[]) =>
  [...cars].sort((a, b) => b.pace - a.pace).map(({ entry }) => entry);

/**
 * One qualifying session: each car's qualifying pace plus noise, fastest on pole. A car can fail
 * to set a time, with its race failure chance scaled by `qualifyingFailureShare`. Those start at
 * the back, in the order of the pace they would have set.
 */
export function simulateQualifying(input: SessionInput): QualifyingOutcome {
  const { cars, rng } = rollSession(input, input.entries, 'qualifying', input.rng);
  const failures = fastestFirst(cars.filter((car) => !car.ran));
  const grid = [...fastestFirst(cars.filter((car) => car.ran)), ...failures];
  return { grid, failures, rng };
}

/**
 * The finishing order of cars that start in `startingOrder`: a car gets past the one ahead only
 * if its pace is more than `overtakingMargin` higher, so cars within the margin keep their order.
 * Each pass puts the two cars in pace order, so the passing always ends.
 */
export function finishingOrder(
  startingOrder: readonly { readonly entry: Entry; readonly pace: number }[],
  overtakingMargin: number,
): Entry[] {
  const order = [...startingOrder];
  let passed = true;
  while (passed) {
    passed = false;
    for (let index = 1; index < order.length; index++) {
      const ahead = order[index - 1];
      const behind = order[index];
      if (ahead && behind && behind.pace > ahead.pace + overtakingMargin) {
        order[index - 1] = behind;
        order[index] = ahead;
        passed = true;
      }
    }
  }
  return order.map(({ entry }) => entry);
}

/**
 * The race: cars start in grid order, each with its race pace plus noise, and a reliability roll
 * decides who finishes. The qualifying failures are passed through to the result. Faster cars pass slower ones only by more than the overtaking margin.
 */
export function simulateRace(input: RaceInput): RaceOutcome {
  const { grid, qualifyingFailures, entries, circuitId, balance } = input;
  const gridIds = new Set(grid.map((entry) => entry.driverId));
  if (grid.length !== entries.length || entries.some((entry) => !gridIds.has(entry.driverId))) {
    throw new RangeError('The grid must hold every entry exactly once');
  }

  const { cars, rng } = rollSession(input, grid, 'race', input.rng);
  const classified = finishingOrder(
    cars.filter((car) => car.ran),
    balance.overtakingMargin,
  );
  const retired = cars.filter((car) => !car.ran).map(({ entry }) => entry);
  return { result: { circuitId, grid, classified, retired, qualifyingFailures }, rng };
}
