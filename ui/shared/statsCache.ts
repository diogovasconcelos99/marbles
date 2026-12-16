import { careerSeasons, careerStats, type Career, type CareerStats } from '../../engine';

/*
 * Careers are immutable: every action that changes one makes a new object. So the stats of a
 * career object never change, and every view rendered from it can share one computation, which
 * grows with the number of seasons. A career no longer referenced drops out with its stats.
 */
const cache = new WeakMap<Career, CareerStats>();

/** Stats over the whole career so far: every past season plus the current one. */
export function statsOf(career: Career): CareerStats {
  let stats = cache.get(career);
  if (!stats) {
    stats = careerStats(careerSeasons(career), career.world.points);
    cache.set(career, stats);
  }
  return stats;
}
