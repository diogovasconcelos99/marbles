/**
 * Plays one seeded career for many seasons and reports how the world changes from year to year,
 * where `stats.ts` looks at many independent runs of the same season. Driver race and qualifying
 * pace come first; car ratings and champions are there for context.
 */
import {
  ageIn,
  average,
  careerSeasons,
  careerStats,
  compareIds,
  createGameState,
  isRegulationYear,
  overallPace,
  SEED_YEAR,
  simulateSeasons,
  standardDeviation,
  startCareer,
  type World,
} from '../engine';

/**
 * One driver's race or qualifying pace in every season they were entered, from the ratings it was
 * raced with.
 */
export interface DriverPaceHistory {
  readonly driverId: string;
  /** Keyed by year. Years the driver was not entered are missing. */
  readonly paceByYear: ReadonlyMap<number, number>;
  /** The driver's age in each season of `paceByYear`, keyed the same way. */
  readonly ageByYear: ReadonlyMap<number, number>;
  readonly firstPace: number;
  readonly lastPace: number;
  readonly peakPace: number;
  /** The first year the driver reached `peakPace`. */
  readonly peakYear: number;
}

/** One car's rating in every season its team was entered. */
export interface CarRatingHistory {
  readonly teamId: string;
  /** Keyed by year. Years the team was not entered are missing. */
  readonly ratingByYear: ReadonlyMap<number, number>;
}

export interface CareerSeasonSummary {
  readonly year: number;
  /** True for the first season raced under new regulations. */
  readonly regulationYear: boolean;
  /** Over the drivers entered that season. */
  readonly averageRacePace: number;
  readonly averageAge: number;
  readonly racePaceSpread: number;
  readonly bestDriverId: string;
  readonly bestDriverRacePace: number;
  readonly averageQualifyingPace: number;
  /** The driver with the highest qualifying pace that season. */
  readonly bestQualifierId: string;
  readonly bestQualifierPace: number;
  readonly driverChampionId: string;
  /** The team the drivers' champion drove for. */
  readonly driverChampionTeamId: string;
  readonly constructorChampionId: string;
  /** Drivers who retired after this season. */
  readonly retirements: number;
  /** Drivers who made their debut this season. None in the first season. */
  readonly rookies: number;
}

/** A driver who retired during the career, as they raced their last season. */
export interface CareerRetirement {
  readonly driverId: string;
  readonly lastSeason: number;
  readonly age: number;
  readonly racePace: number;
  /** Their overall pace (race and qualifying averaged) minus the grid's average that season. */
  readonly overallPaceAboveAverage: number;
}

/** A driver who made their debut during the career. */
export interface CareerRookie {
  readonly driverId: string;
  readonly nationality: string;
  readonly debutYear: number;
  /** Age, race pace and qualifying pace on arrival. */
  readonly age: number;
  readonly racePace: number;
  readonly qualifyingPace: number;
  /** The best race pace they raced with during the career, and their age then. */
  readonly peakRacePace: number;
  readonly peakAge: number;
}

export interface TitleCount {
  readonly id: string;
  readonly titles: number;
}

export interface CareerSummary {
  /** The career's world after its last season, which knows every driver and team in it. */
  readonly world: World;
  /** Every driver who raced, highest last race pace first. */
  readonly driverRacePaces: readonly DriverPaceHistory[];
  /** Every driver who raced, highest last qualifying pace first. */
  readonly driverQualifyingPaces: readonly DriverPaceHistory[];
  /** Every team that raced, in entry order of the first season. */
  readonly carRatings: readonly CarRatingHistory[];
  /** Oldest first. */
  readonly seasons: readonly CareerSeasonSummary[];
  /** Every drivers' champion, most titles first. */
  readonly driverTitles: readonly TitleCount[];
  /** Oldest first, then in entry order. */
  readonly retirements: readonly CareerRetirement[];
  /** Oldest first, then in entry order. */
  readonly rookies: readonly CareerRookie[];
}

/** Most first, then by id so the order never depends on the input order. */
function byCountDescending<T>(
  items: readonly T[],
  count: (item: T) => number,
  id: (item: T) => string,
) {
  return [...items].sort((a, b) => count(b) - count(a) || compareIds(id(a), id(b)));
}

/**
 * Starts a career in the seed year as the first driver on the grid and plays `seasonCount`
 * seasons. The player's choice of driver does not affect the simulation.
 */
export function summariseCareer(world: World, seasonCount: number, seed: number): CareerSummary {
  const playerDriverId = world.entries[0]?.driverId;
  if (playerDriverId === undefined) throw new RangeError('The world has no entries');

  const started = startCareer(world, createGameState(seed), playerDriverId, SEED_YEAR);
  const { career } = simulateSeasons(started, seasonCount);
  if (!career) throw new RangeError('The career was lost while simulating');

  const seasons = careerSeasons(career);
  const stats = careerStats(seasons, career.world.points);
  const championByYear = new Map(stats.champions.map((champion) => [champion.year, champion]));

  const racePacesByDriver = new Map<string, Map<number, number>>();
  const qualifyingPacesByDriver = new Map<string, Map<number, number>>();
  const ratingsByTeam = new Map<string, Map<number, number>>();
  const record = (
    histories: Map<string, Map<number, number>>,
    id: string,
    year: number,
    value: number,
  ) => {
    const history = histories.get(id) ?? new Map<number, number>();
    history.set(year, value);
    histories.set(id, history);
  };

  const firstYear = seasons[0]?.year ?? SEED_YEAR;
  const driverOf = (driverId: string) => career.world.drivers.find((d) => d.id === driverId);
  const retiredAfter = (driverId: string) => driverOf(driverId)?.retiredAfter;
  const debutOf = (driverId: string) => driverOf(driverId)?.debutYear;

  const seasonSummaries = seasons.map((season): CareerSeasonSummary => {
    const champion = championByYear.get(season.year);
    if (!champion) throw new RangeError(`No champion for ${season.year}`);

    const paces = season.entries.map(({ driverId, teamId }) => {
      const racePace = season.ratings.race[driverId] ?? 0;
      const qualifyingPace = season.ratings.qualifying[driverId] ?? 0;
      record(racePacesByDriver, driverId, season.year, racePace);
      record(qualifyingPacesByDriver, driverId, season.year, qualifyingPace);
      record(ratingsByTeam, teamId, season.year, season.ratings.cars[teamId]?.carRating ?? 0);
      const driver = career.world.drivers.find((d) => d.id === driverId);
      return {
        driverId,
        racePace,
        qualifyingPace,
        age: driver ? ageIn(driver, season.year) : Number.NaN,
      };
    });
    const [best] = byCountDescending(
      paces,
      (s) => s.racePace,
      (s) => s.driverId,
    );
    const [bestQualifier] = byCountDescending(
      paces,
      (s) => s.qualifyingPace,
      (s) => s.driverId,
    );

    return {
      year: season.year,
      regulationYear: isRegulationYear(career.world, season.year),
      averageRacePace: average(paces.map((s) => s.racePace)),
      averageAge: average(paces.map((s) => s.age)),
      racePaceSpread: standardDeviation(paces.map((s) => s.racePace)),
      bestDriverId: best?.driverId ?? '',
      bestDriverRacePace: best?.racePace ?? 0,
      averageQualifyingPace: average(paces.map((s) => s.qualifyingPace)),
      bestQualifierId: bestQualifier?.driverId ?? '',
      bestQualifierPace: bestQualifier?.qualifyingPace ?? 0,
      driverChampionId: champion.driverId,
      driverChampionTeamId: champion.driverTeamId,
      constructorChampionId: champion.constructorId,
      retirements: season.entries.filter(({ driverId }) => retiredAfter(driverId) === season.year)
        .length,
      rookies:
        season.year === firstYear
          ? 0
          : season.entries.filter(({ driverId }) => debutOf(driverId) === season.year).length,
    };
  });

  /* The same history for either pace, highest last pace first. */
  const paceHistories = (pacesByDriver: Map<string, Map<number, number>>) =>
    byCountDescending(
      [...pacesByDriver].map(([driverId, paceByYear]): DriverPaceHistory => {
        const history = [...paceByYear].map(([year, pace]) => ({ year, pace }));
        const peak = history.reduce((best, entry) => (entry.pace > best.pace ? entry : best));
        const driver = career.world.drivers.find((d) => d.id === driverId);
        return {
          driverId,
          paceByYear,
          ageByYear: new Map(
            history.map(({ year }) => [year, driver ? ageIn(driver, year) : Number.NaN]),
          ),
          firstPace: history[0]?.pace ?? 0,
          lastPace: history.at(-1)?.pace ?? 0,
          peakPace: peak.pace,
          peakYear: peak.year,
        };
      }),
      (d) => d.lastPace,
      (d) => d.driverId,
    );

  const titlesById = new Map<string, number>();
  for (const { driverId } of stats.champions) {
    titlesById.set(driverId, (titlesById.get(driverId) ?? 0) + 1);
  }
  const driverTitles = [...titlesById].map(([id, titles]) => ({ id, titles }));

  const retirements = seasons.flatMap((season) => {
    const overallOf = (driverId: string) =>
      overallPace({
        racePace: season.ratings.race[driverId] ?? 0,
        qualifyingPace: season.ratings.qualifying[driverId] ?? 0,
      });
    const gridAverage = average(season.entries.map(({ driverId }) => overallOf(driverId)));
    return season.entries.flatMap(({ driverId }): CareerRetirement[] => {
      const driver = driverOf(driverId);
      if (!driver || driver.retiredAfter !== season.year) return [];
      const racePace = season.ratings.race[driverId] ?? 0;
      return [
        {
          driverId,
          lastSeason: season.year,
          age: ageIn(driver, season.year),
          racePace,
          overallPaceAboveAverage: overallOf(driverId) - gridAverage,
        },
      ];
    });
  });

  const rookies = seasons.slice(1).flatMap((season) =>
    season.entries.flatMap(({ driverId }): CareerRookie[] => {
      const driver = driverOf(driverId);
      const racePaces = racePacesByDriver.get(driverId);
      if (!driver || driver.debutYear !== season.year || !racePaces) return [];
      const [peakYear, peakRacePace] = [...racePaces].reduce((best, entry) =>
        entry[1] > best[1] ? entry : best,
      );
      return [
        {
          driverId,
          nationality: driver.nationality,
          debutYear: season.year,
          age: ageIn(driver, season.year),
          racePace: season.ratings.race[driverId] ?? 0,
          qualifyingPace: season.ratings.qualifying[driverId] ?? 0,
          peakRacePace,
          peakAge: ageIn(driver, peakYear),
        },
      ];
    }),
  );

  return {
    world: career.world,
    retirements,
    rookies,
    driverRacePaces: paceHistories(racePacesByDriver),
    driverQualifyingPaces: paceHistories(qualifyingPacesByDriver),
    carRatings: [...ratingsByTeam].map(([teamId, ratingByYear]) => ({ teamId, ratingByYear })),
    seasons: seasonSummaries,
    driverTitles: byCountDescending(
      driverTitles,
      (t) => t.titles,
      (t) => t.id,
    ),
  };
}

/** Race pace a rookie must reach at their peak to count as a star. */
export const STAR_RACE_PACE = 90;
/** The age by which every driver has reached their peak, on the current ageing curve. */
const PEAK_AGE = 27;

/** One stretch of debut years, and how many rookies of it became stars, per career. */
export interface StarYears {
  readonly firstYear: number;
  readonly lastYear: number;
  /** Averages per career. */
  readonly rookiesPerCareer: number;
  readonly starsPerCareer: number;
  /** Fewest and most stars in these years over the careers. */
  readonly fewestStars: number;
  readonly mostStars: number;
}

export interface GridYear {
  readonly year: number;
  readonly averageRacePace: number;
  readonly averageAge: number;
  /** Over the careers. */
  readonly retirements: number;
  readonly rookies: number;
}

export interface CareersSummary {
  readonly careerCount: number;
  readonly seasonCount: number;
  /** Retirements by the age of the last season, over every career. */
  readonly retirementsByAge: ReadonlyMap<number, number>;
  readonly averageRetirementAge: number;
  /** Rookies by arrival age, over every career. */
  readonly rookiesByAge: ReadonlyMap<number, number>;
  /**
   * Only debut years whose rookies all reach `PEAK_AGE` before the careers end, so every star has had
   * the time to become one.
   */
  readonly starYears: readonly StarYears[];
  /** Averages over the careers, for every season. */
  readonly grid: readonly GridYear[];
}

/** Counts of each value, keyed by value, lowest first. */
function countsOf(values: readonly number[]): ReadonlyMap<number, number> {
  const counts = new Map<number, number>();
  for (const value of [...values].sort((a, b) => a - b))
    counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

/**
 * Plays one career from each seed for `seasonCount` seasons and sums up retirements, rookies and
 * the grid, so tuning is judged on many careers rather than one.
 */
export function summariseCareers(
  world: World,
  seasonCount: number,
  seeds: readonly number[],
): CareersSummary {
  const careers = seeds.map((seed) => summariseCareer(world, seasonCount, seed));
  const lastYear = SEED_YEAR + seasonCount - 1;
  const youngestRookieAge = world.balance.rookies.youngestAge;

  const starYears: StarYears[] = [];
  for (let firstYear = SEED_YEAR + 1; ; firstYear += 10) {
    const lastDebutYear = firstYear + 9;
    if (lastDebutYear + (PEAK_AGE - youngestRookieAge) > lastYear) break;
    const inStarYears = (r: CareerRookie) =>
      r.debutYear >= firstYear && r.debutYear <= lastDebutYear;
    const rookies = careers.map((c) => c.rookies.filter(inStarYears));
    const stars = rookies.map(
      (list) => list.filter((r) => r.peakRacePace >= STAR_RACE_PACE).length,
    );
    starYears.push({
      firstYear,
      lastYear: lastDebutYear,
      rookiesPerCareer: average(rookies.map((list) => list.length)),
      starsPerCareer: average(stars),
      fewestStars: Math.min(...stars),
      mostStars: Math.max(...stars),
    });
  }

  const retirements = careers.flatMap((c) => c.retirements);
  return {
    careerCount: careers.length,
    seasonCount,
    retirementsByAge: countsOf(retirements.map((r) => r.age)),
    averageRetirementAge: average(retirements.map((r) => r.age)),
    rookiesByAge: countsOf(careers.flatMap((c) => c.rookies.map((r) => r.age))),
    starYears,
    grid: (careers[0]?.seasons ?? []).map((first, index) => {
      const sameYear = careers.map((c) => c.seasons[index] ?? first);
      return {
        year: first.year,
        averageRacePace: average(sameYear.map((s) => s.averageRacePace)),
        averageAge: average(sameYear.map((s) => s.averageAge)),
        retirements: average(sameYear.map((s) => s.retirements)),
        rookies: average(sameYear.map((s) => s.rookies)),
      };
    }),
  };
}
