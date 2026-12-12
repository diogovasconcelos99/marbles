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

  return {
    world: career.world,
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
