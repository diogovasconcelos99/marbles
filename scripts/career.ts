/**
 * Plays one seeded career for many seasons and reports how the world changes from year to year,
 * where `stats.ts` looks at many independent runs of the same season. Driver race and qualifying
 * pace come first; car ratings and champions are there for context.
 */
import {
  advanceToSeasonEnd,
  ageIn,
  average,
  careerSeasons,
  careerStats,
  compareIds,
  createGameState,
  isRegulationYear,
  lastSeasonsRaced,
  overallPace,
  runOffSeason,
  SEED_YEAR,
  standardDeviation,
  startCareer,
  teamOfDriver,
  type OffSeason,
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
  /** Drivers who retired in the winter after this season by choice (the age roll). */
  readonly retirements: number;
  /** Drivers who retired in the winter after this season after too many winters without a seat. */
  readonly seatlessRetirements: number;
  /** Drivers who made their debut this season. None in the first season. */
  readonly rookies: number;
  /** Drivers racing for a different team than in the last season they raced, returns included. */
  readonly teamChanges: number;
  /** Drivers back on the grid after sitting at least one season out. */
  readonly returns: number;
  /** Drivers who raced the season before and are still active but have no seat this season. */
  readonly dropped: number;
  /** Active drivers without a seat this season, prospects included. */
  readonly freeAgents: number;
}

/** A driver who retired during the career, as they raced their last season. */
export interface CareerRetirement {
  readonly driverId: string;
  readonly lastSeason: number;
  /** The season the winter they retired in leads into. */
  readonly offSeasonBefore: number;
  /** True when they retired for going too many winters without a seat, not by choice. */
  readonly withoutSeat: boolean;
  /** Seasons sat out between their last season and the retirement. */
  readonly seasonsOut: number;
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

/** One contract signed during the career, renewals included. The player's renewals are left out. */
export interface CareerSigning {
  /** The first season of the contract. */
  readonly year: number;
  readonly driverId: string;
  readonly teamId: string;
  readonly years: number;
  /** Age in the first season of the contract. */
  readonly age: number;
  /** Overall pace on signing, after the winter's ageing. */
  readonly overallPace: number;
  /**
   * renewal: stays at the team they raced for the season before. move: from another team.
   * return: back after sitting at least one season out. rookie: debuts.
   */
  readonly kind: 'renewal' | 'move' | 'return' | 'rookie';
  /** The team they last raced for, if any. */
  readonly fromTeamId: string | undefined;
  /**
   * For a move: the new team's car rating minus the old team's, both as raced in the first
   * season of the contract. Undefined for other kinds.
   */
  readonly carRatingGain: number | undefined;
}

/** Drivers who raced the season before a winter and are still active, but have no seat after it. */
export interface CareerSeatLoss {
  readonly year: number;
  readonly driverId: string;
  readonly fromTeamId: string;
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
  /** Oldest first, then in signing order. */
  readonly signings: readonly CareerSigning[];
  /** Oldest first, then in entry order of the season before. */
  readonly seatLosses: readonly CareerSeatLoss[];
  /**
   * The length of the contract every AI seat was raced on, one value per seat per season. Seats
   * still on a contract from the seed data are left out.
   */
  readonly seatContractYears: readonly number[];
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

  /* The same calls as simulateSeasons, keeping every winter's report. */
  let state = advanceToSeasonEnd(
    startCareer(world, createGameState(seed), playerDriverId, SEED_YEAR),
  );
  const offSeasons = new Map<number, OffSeason>();
  for (let played = 1; played < seasonCount; played++) {
    const next = runOffSeason(state);
    offSeasons.set(next.offSeason.year, next.offSeason);
    state = advanceToSeasonEnd(next.state);
  }
  const { career } = state;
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

  const driverOf = (driverId: string) => career.world.drivers.find((d) => d.id === driverId);
  const seasonOf = (year: number) => seasons.find((season) => season.year === year);
  const lastRacedBy = lastSeasonsRaced(seasons);
  /* The team each driver last raced for before `year`, and whether that was the season before. */
  const lastTeamBefore = (driverId: string, year: number) => {
    for (let index = seasons.length - 1; index >= 0; index--) {
      const season = seasons[index];
      if (!season || season.year >= year) continue;
      const teamId = teamOfDriver(season, driverId);
      if (teamId !== undefined) return { teamId, seasonBefore: season.year === year - 1 };
    }
    return undefined;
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
      retirements: offSeasons.get(season.year + 1)?.retiredDriverIds.length ?? 0,
      seatlessRetirements: offSeasons.get(season.year + 1)?.seatlessRetiredDriverIds.length ?? 0,
      rookies: offSeasons.get(season.year)?.rookieIds.length ?? 0,
      teamChanges: season.entries.filter(({ driverId, teamId }) => {
        const last = lastTeamBefore(driverId, season.year);
        return last !== undefined && last.teamId !== teamId;
      }).length,
      returns: season.entries.filter(({ driverId }) => {
        const last = lastTeamBefore(driverId, season.year);
        return last !== undefined && !last.seasonBefore;
      }).length,
      dropped: (offSeasons.get(season.year)?.freeAgentIds ?? []).filter(
        (driverId) => lastTeamBefore(driverId, season.year)?.seasonBefore,
      ).length,
      freeAgents: offSeasons.get(season.year)?.freeAgentIds.length ?? 0,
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

  const retirements = [...offSeasons.values()].flatMap((offSeason) => {
    const retiree =
      (withoutSeat: boolean) =>
      (driverId: string): CareerRetirement[] => {
        const driver = driverOf(driverId);
        /* The last season raced, which for a seatless retirement is before `retiredAfter`. */
        const lastSeason = lastRacedBy.get(driverId);
        const season = lastSeason === undefined ? undefined : seasonOf(lastSeason);
        if (!driver || lastSeason === undefined || !season) return [];
        const overallOf = (id: string) =>
          overallPace({
            racePace: season.ratings.race[id] ?? 0,
            qualifyingPace: season.ratings.qualifying[id] ?? 0,
          });
        const gridAverage = average(season.entries.map((entry) => overallOf(entry.driverId)));
        return [
          {
            driverId,
            lastSeason,
            offSeasonBefore: offSeason.year,
            withoutSeat,
            seasonsOut: offSeason.year - 1 - lastSeason,
            age: ageIn(driver, lastSeason),
            racePace: season.ratings.race[driverId] ?? 0,
            overallPaceAboveAverage: overallOf(driverId) - gridAverage,
          },
        ];
      };
    return [
      ...offSeason.retiredDriverIds.flatMap(retiree(false)),
      ...offSeason.seatlessRetiredDriverIds.flatMap(retiree(true)),
    ];
  });

  const signings = [...offSeasons.values()].flatMap((offSeason) => {
    const season = seasonOf(offSeason.year);
    const rookieIds = new Set(offSeason.rookieIds);
    return offSeason.signings.flatMap((seat): CareerSigning[] => {
      const driver = driverOf(seat.driverId);
      if (!driver || seat.driverId === playerDriverId) return [];
      const last = lastTeamBefore(seat.driverId, offSeason.year);
      const kind = rookieIds.has(seat.driverId)
        ? 'rookie'
        : !last?.seasonBefore
          ? 'return'
          : last.teamId === seat.teamId
            ? 'renewal'
            : 'move';
      return [
        {
          year: offSeason.year,
          driverId: seat.driverId,
          teamId: seat.teamId,
          years: seat.contractUntil - offSeason.year + 1,
          age: ageIn(driver, offSeason.year),
          overallPace: overallPace({
            racePace: season?.ratings.race[seat.driverId] ?? 0,
            qualifyingPace: season?.ratings.qualifying[seat.driverId] ?? 0,
          }),
          kind,
          fromTeamId: last?.teamId,
          carRatingGain:
            kind === 'move' && last
              ? (season?.ratings.cars[seat.teamId]?.carRating ?? 0) -
                (season?.ratings.cars[last.teamId]?.carRating ?? 0)
              : undefined,
        },
      ];
    });
  });

  const seatLosses = [...offSeasons.values()].flatMap((offSeason) => {
    const before = seasonOf(offSeason.year - 1);
    const freeAgents = new Set(offSeason.freeAgentIds);
    return (before?.entries ?? []).flatMap(({ driverId, teamId }): CareerSeatLoss[] =>
      freeAgents.has(driverId) ? [{ year: offSeason.year, driverId, fromTeamId: teamId }] : [],
    );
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

  const seatContractYears = seasons.flatMap((season) =>
    season.entries.flatMap(({ driverId, teamId }) => {
      const covering = signings.findLast(
        (x) => x.driverId === driverId && x.teamId === teamId && x.year <= season.year,
      );
      return covering && covering.year + covering.years > season.year ? [covering.years] : [];
    }),
  );

  return {
    world: career.world,
    retirements,
    rookies,
    signings,
    seatLosses,
    seatContractYears,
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
  readonly seatlessRetirements: number;
  readonly rookies: number;
  readonly teamChanges: number;
  readonly dropped: number;
  readonly freeAgents: number;
}

/** Moves whose car rating gain is at least `lowest` and below `highest`. */
export interface CarRatingGainRange {
  /** Undefined for the first, open-ended range of moves to worse cars. */
  readonly lowest: number | undefined;
  /** Undefined for the last, open-ended range. */
  readonly highest: number | undefined;
  readonly moves: number;
}

/** Contracts signed by drivers of one age range, over every career. */
export interface ContractAges {
  readonly youngestAge: number;
  /** Undefined for the last, open-ended range. */
  readonly oldestAge: number | undefined;
  readonly signings: number;
  readonly averageYears: number;
  /** Share of these signings at 1 season. */
  readonly oneYearShare: number;
}

export interface CareersSummary {
  readonly careerCount: number;
  readonly seasonCount: number;
  /** Retirements by the age of the last season, over every career. */
  readonly retirementsByAge: ReadonlyMap<number, number>;
  /** The share of `retirementsByAge` who retired for going too long without a seat. */
  readonly seatlessRetirementsByAge: ReadonlyMap<number, number>;
  readonly averageRetirementAge: number;
  /** Over the retirements by choice only. */
  readonly averageChosenRetirementAge: number;
  /** Signings by contract length in seasons, over every career, the player's left out. */
  readonly contractsByYears: ReadonlyMap<number, number>;
  /**
   * AI seats on the grid by the length of the contract they are raced on, over every season and
   * career, like a snapshot of the grid's contracts each year. Contracts from the seed data, whose
   * length is unknown, are left out.
   */
  readonly seatsByContractYears: ReadonlyMap<number, number>;
  readonly contractsByAge: readonly ContractAges[];
  /** Moves between teams by how much better the new car is, over every career. */
  readonly movesByCarRatingGain: readonly CarRatingGainRange[];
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

/** Car rating gains of moves: from the lower bound, included, to the next, excluded. */
const CAR_RATING_GAIN_BOUNDS: readonly number[] = [0, 0.5, 1, 2, 4];

/** Age ranges for contract lengths, both ends included; the last is open-ended. */
const CONTRACT_AGE_RANGES: readonly (readonly [number, number | undefined])[] = [
  [18, 22],
  [23, 26],
  [27, 30],
  [31, 34],
  [35, undefined],
];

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
  const signings = careers.flatMap((c) => c.signings);
  const contractsByAge = CONTRACT_AGE_RANGES.map(([youngestAge, oldestAge]): ContractAges => {
    const inRange = signings.filter(
      (signing) =>
        signing.age >= youngestAge && (oldestAge === undefined || signing.age <= oldestAge),
    );
    return {
      youngestAge,
      oldestAge,
      signings: inRange.length,
      averageYears: average(inRange.map((signing) => signing.years)),
      oneYearShare: inRange.filter((signing) => signing.years === 1).length / inRange.length,
    };
  });
  return {
    careerCount: careers.length,
    seasonCount,
    retirementsByAge: countsOf(retirements.map((r) => r.age)),
    seatlessRetirementsByAge: countsOf(retirements.filter((r) => r.withoutSeat).map((r) => r.age)),
    averageRetirementAge: average(retirements.map((r) => r.age)),
    averageChosenRetirementAge: average(
      retirements.filter((r) => !r.withoutSeat).map((r) => r.age),
    ),
    contractsByYears: countsOf(signings.map((signing) => signing.years)),
    seatsByContractYears: countsOf(careers.flatMap((c) => c.seatContractYears)),
    contractsByAge,
    movesByCarRatingGain: [undefined, ...CAR_RATING_GAIN_BOUNDS].map((lowest, index) => {
      const highest = CAR_RATING_GAIN_BOUNDS[index];
      return {
        lowest,
        highest,
        moves: signings.filter(
          ({ carRatingGain: gain }) =>
            gain !== undefined &&
            (lowest === undefined || gain >= lowest) &&
            (highest === undefined || gain < highest),
        ).length,
      };
    }),
    rookiesByAge: countsOf(careers.flatMap((c) => c.rookies.map((r) => r.age))),
    starYears,
    grid: (careers[0]?.seasons ?? []).map((first, index) => {
      const sameYear = careers.map((c) => c.seasons[index] ?? first);
      return {
        year: first.year,
        averageRacePace: average(sameYear.map((s) => s.averageRacePace)),
        averageAge: average(sameYear.map((s) => s.averageAge)),
        retirements: average(sameYear.map((s) => s.retirements)),
        seatlessRetirements: average(sameYear.map((s) => s.seatlessRetirements)),
        rookies: average(sameYear.map((s) => s.rookies)),
        teamChanges: average(sameYear.map((s) => s.teamChanges)),
        dropped: average(sameYear.map((s) => s.dropped)),
        freeAgents: average(sameYear.map((s) => s.freeAgents)),
      };
    }),
  };
}
