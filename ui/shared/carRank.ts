import { rankAmong, type Season } from '../../engine';

/** Where a car of this rating ranks among the season's cars: 1 for the fastest. */
export function carRankIn(season: Season | undefined, carRating: number): number {
  const cars = Object.values(season?.ratings.cars ?? {});
  return rankAmong(
    carRating,
    cars.map((car) => car.carRating),
  );
}
