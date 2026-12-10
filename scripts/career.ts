/**
 * Plays one seeded career for many seasons and reports how the world changes from year to year,
 * where `stats.ts` looks at many independent runs of the same season. Driver skill comes first;
 * car ratings and champions are there for context.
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

/** One driver's skill in every season they were entered, from the ratings it was raced with. */
export interface DriverSkillHistory {
  readonly driverId: string;
  /** The driver's age in the last season they raced. */
  readonly lastAge: number;
  /** Keyed by year. Years the driver was not entered are missing. */
  readonly skillByYear: ReadonlyMap<number, number>;
  readonly firstSkill: number;
  readonly lastSkill: number;
  readonly peakSkill: number;
  /** The first year the driver reached `peakSkill`. */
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
  readonly averageSkill: number;
  readonly averageAge: number;
  readonly skillSpread: number;
  readonly bestDriverId: string;
  readonly bestDriverSkill: number;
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
  /** Every driver who raced, highest last skill first. */
  readonly driverSkills: readonly DriverSkillHistory[];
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
 * Up to `maxColumns` of the years, evenly spaced, always including the first and the last, so a
 * long career still fits a table one column per year.
 */
export function yearsToShow(years: readonly number[], maxColumns: number): number[] {
  if (!Number.isInteger(maxColumns) || maxColumns < 2) {
    throw new RangeError('Expected at least 2 columns');
  }
  if (years.length <= maxColumns) return [...years];

  const step = (years.length - 1) / (maxColumns - 1);
  const indexes = new Set(
    Array.from({ length: maxColumns }, (_, column) => Math.round(column * step)),
  );
  return [...indexes].flatMap((index) => years[index] ?? []);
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

  const skillsByDriver = new Map<string, Map<number, number>>();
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

    const skills = season.entries.map(({ driverId, teamId }) => {
      const skill = season.ratings.drivers[driverId] ?? 0;
      record(skillsByDriver, driverId, season.year, skill);
      record(ratingsByTeam, teamId, season.year, season.ratings.cars[teamId]?.carRating ?? 0);
      const driver = career.world.drivers.find((d) => d.id === driverId);
      return { driverId, skill, age: driver ? ageIn(driver, season.year) : Number.NaN };
    });
    const [best] = byCountDescending(
      skills,
      (s) => s.skill,
      (s) => s.driverId,
    );

    return {
      year: season.year,
      regulationYear: isRegulationYear(career.world, season.year),
      averageSkill: average(skills.map((s) => s.skill)),
      averageAge: average(skills.map((s) => s.age)),
      skillSpread: standardDeviation(skills.map((s) => s.skill)),
      bestDriverId: best?.driverId ?? '',
      bestDriverSkill: best?.skill ?? 0,
      driverChampionId: champion.driverId,
      driverChampionTeamId: champion.driverTeamId,
      constructorChampionId: champion.constructorId,
    };
  });

  const driverSkills = [...skillsByDriver].map(([driverId, skillByYear]): DriverSkillHistory => {
    const history = [...skillByYear].map(([year, skill]) => ({ year, skill }));
    const peak = history.reduce((best, entry) => (entry.skill > best.skill ? entry : best));
    const lastYear = history.at(-1)?.year ?? SEED_YEAR;
    const driver = career.world.drivers.find((d) => d.id === driverId);
    return {
      driverId,
      lastAge: driver ? ageIn(driver, lastYear) : Number.NaN,
      skillByYear,
      firstSkill: history[0]?.skill ?? 0,
      lastSkill: history.at(-1)?.skill ?? 0,
      peakSkill: peak.skill,
      peakYear: peak.year,
    };
  });

  const titlesById = new Map<string, number>();
  for (const { driverId } of stats.champions) {
    titlesById.set(driverId, (titlesById.get(driverId) ?? 0) + 1);
  }
  const driverTitles = [...titlesById].map(([id, titles]) => ({ id, titles }));

  return {
    world: career.world,
    driverSkills: byCountDescending(
      driverSkills,
      (d) => d.lastSkill,
      (d) => d.driverId,
    ),
    carRatings: [...ratingsByTeam].map(([teamId, ratingByYear]) => ({ teamId, ratingByYear })),
    seasons: seasonSummaries,
    driverTitles: byCountDescending(
      driverTitles,
      (t) => t.titles,
      (t) => t.id,
    ),
  };
}
