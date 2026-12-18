/** A car's pace from its car and driver ratings, as qualifying, the race and the stats use it. */
import type { Season } from '../season';
import type { RaceBalance } from './balance';
import type { Entry } from './schema';

/** The two sessions of a race weekend. Drivers have a pace rating for each. */
export type Session = 'qualifying' | 'race';

type PaceInputs = Pick<Season, 'form' | 'ratings'>;

/**
 * A car's pace in a session before noise and reliability: the weighted car rating and the
 * driver's pace for that session with the driver's season form. Qualifying, the race and the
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
    weights.car * car.carRating + weights.driver * (driverPace + (form.drivers[driverId] ?? 0))
  );
}

/* The car's ratings this season. Throws when there are none, which a valid season never lacks. */
export function carRatingsOf(ratings: PaceInputs['ratings'], teamId: string) {
  const car = ratings.cars[teamId];
  if (car === undefined) throw new RangeError(`No car ratings for ${teamId}`);
  return car;
}
