/** The static data a season is built from, with the cross-reference checks between its parts. */
import { z } from 'zod';
import {
  circuitSchema,
  driverSchema,
  isProspect,
  issueReporter,
  MAX_RATING,
  seatSchema,
  teamSchema,
} from './domain';

/** Tuning knobs of the race model. */
export const balanceSchema = z
  .strictObject({
    /** How much car rating and driver skill count towards race pace. Must add up to 1. */
    weights: z
      .strictObject({ car: z.number().min(0).max(1), driver: z.number().min(0).max(1) })
      .refine(({ car, driver }) => Math.abs(car + driver - 1) < 1e-9, 'Weights must add up to 1')
      .readonly(),
    /** Standard deviation of the per-race randomness, in rating points. */
    raceNoise: z.number().min(0),
    /** Standard deviation of the randomness of a qualifying lap, in rating points. */
    qualifyingNoise: z.number().min(0),
    /**
     * A car's chance of failing to set a qualifying time, as a share of its chance of failing in
     * the race: qualifying is much shorter. 1 makes them equal.
     */
    qualifyingFailureShare: z.number().min(0).max(1),
    /**
     * How much faster than the car ahead a car must be in the race to pass it, in pace points.
     * Cars closer than this keep their grid order, so qualifying matters.
     */
    overtakingMargin: z.number().min(0),
    /** Standard deviation of the season-long offset of each team and driver, in rating points. */
    seasonForm: z.number().min(0),
    /** How car ratings change between seasons. */
    development: z
      .strictObject({
        /** Standard deviation of a car rating's random change in an ordinary winter, in rating points. */
        yearlySwing: z.number().min(0),
        /** The same, in a winter before new regulations, when the order shuffles more. */
        regulationSwing: z.number().min(0),
        /** The first season raced under new regulations, then every `regulationEvery` years. */
        firstRegulationYear: z.number().int(),
        regulationEvery: z.number().int().min(1),
        /**
         * The share of its gap to the top rating every car closes in an ordinary winter. Worse
         * cars have more to close, so they gain more and the field tightens until new rules.
         */
        catchUpRate: z.number().min(0).max(1),
        /** The field's average rating in the first season under new regulations. */
        newRegulationsAverage: z.number().min(0).max(MAX_RATING),
        /**
         * Standard deviation of car ratings across the field in the first season under new
         * regulations, before catching up tightens it again.
         */
        newRegulationsSpread: z.number().min(0),
        /**
         * No car starts new regulations above this, so even the best car of a new set has room
         * to develop. Cars spread past it are trimmed down to it.
         */
        newRegulationsMaxRating: z.number().int().min(0).max(MAX_RATING),
        /** No car rating falls below this. */
        minCarRating: z.number().int().min(0).max(MAX_RATING),
      })
      .refine(
        ({ minCarRating, newRegulationsMaxRating }) => minCarRating <= newRegulationsMaxRating,
        'minCarRating must not be above newRegulationsMaxRating',
      )
      .readonly(),
    /**
     * How driver skill changes with age between seasons. The expected change follows two
     * parabolas: gains shrink from `growthAtReferenceAge` at `growthReferenceAge` to nothing at
     * `peakFromAge`, skill holds until `declineFromAge`, then losses grow to
     * `declineAtReferenceAge` at `declineReferenceAge` and keep growing after it.
     */
    ageing: z
      .strictObject({
        growthReferenceAge: z.number().int(),
        /** Expected gain at `growthReferenceAge`, in skill points per year. */
        growthAtReferenceAge: z.number().min(0),
        /** The first age with no expected change. */
        peakFromAge: z.number().int(),
        /** The last age with no expected change. */
        declineFromAge: z.number().int(),
        declineReferenceAge: z.number().int(),
        /** Expected loss at `declineReferenceAge`, in skill points per year, as a positive number. */
        declineAtReferenceAge: z.number().min(0),
        /**
         * Gains scale with the gap to the top rating: a young driver this many points below it
         * gains exactly the curve's change, one further below gains more and one closer gains
         * less, by (top rating - skill) / growthReferenceGap.
         */
        growthReferenceGap: z.number().positive(),
      })
      .refine(
        (a) =>
          a.growthReferenceAge < a.peakFromAge &&
          a.peakFromAge <= a.declineFromAge &&
          a.declineFromAge < a.declineReferenceAge,
        'Ageing ages must run growth reference < peak <= decline < decline reference',
      )
      .readonly(),
    /**
     * When drivers retire, the player's included, decided after each season by the age they raced
     * it at.
     */
    retirement: z
      .strictObject({
        /**
         * The base chance of retiring after a season raced at a given age is a parabola: nothing
         * at `fromAge` and younger, `chanceAtReferenceAge` at `referenceAge`, growing with the
         * square of the years past `fromAge`.
         */
        fromAge: z.number().int(),
        referenceAge: z.number().int(),
        chanceAtReferenceAge: z.number().min(0).max(1),
        /** Drivers this old or older always retire. */
        alwaysFromAge: z.number().int(),
        /**
         * Every this many points of overall pace (race and qualifying pace averaged) above the
         * grid's average halves the chance, and every this many below doubles it, so good drivers
         * race on for longer.
         */
        skillHalvingGap: z.number().positive(),
        /** No driver younger than `alwaysFromAge` retires with a higher chance than this. */
        maxChance: z.number().min(0).max(1),
      })
      .refine(
        ({ fromAge, referenceAge, alwaysFromAge }) =>
          fromAge < referenceAge && referenceAge < alwaysFromAge,
        'Retirement ages must run fromAge < referenceAge < alwaysFromAge',
      )
      .readonly(),
    /**
     * How AI teams fill their seats each winter. Teams pick in order of car rating, best first,
     * from the free agents: drivers whose contract ended, drivers who sat the last season out
     * and the new prospects.
     */
    market: z
      .strictObject({
        /**
         * Teams judge a candidate by their overall pace (race and qualifying pace averaged)
         * projected this many seasons ahead along the ageing curve while they are still
         * improving, so youth counts, and by their pace now once they are not.
         */
        projectionSeasons: z.number().int().min(0),
        /** Points added to a driver's score by the team they last raced for. */
        loyaltyBonus: z.number().min(0),
        /**
         * A driver whose contract ended at a team that wants to keep them only leaves for a team
         * whose car rating is more than this many points higher.
         */
        switchMargin: z.number().min(0),
        /**
         * Standard deviation of each candidate's random offset in a winter, in pace points, so
         * teams do not read the ratings perfectly. One draw per candidate, shared by every team.
         */
        candidateNoise: z.number().min(0),
        /** New prospects who join the free-agent pool each winter. */
        prospectsPerYear: z.number().int().min(0),
        /**
         * A driver without a seat in this many winters in a row retires. A prospect who has
         * never raced is removed instead.
         */
        seatlessOffSeasonsToRetire: z.number().int().min(1),
      })
      .readonly(),
    /**
     * How many seasons a contract runs. The expected length grows from 1 with how close the
     * driver's overall pace is to the best on the market, squared so only the very best get long
     * deals, times a bell over age centred on `peakAge`: young and old drivers get short deals.
     */
    contracts: z
      .strictObject({
        maxYears: z.number().int().min(1),
        /** A driver this many points or more below the best overall pace expects 1 season. */
        skillRange: z.number().positive(),
        peakAge: z.number(),
        /** Standard deviation of the bell over age, in years. */
        ageSpread: z.number().positive(),
        /** Standard deviation of the random offset to the expected length, in seasons. */
        lengthNoise: z.number().min(0),
      })
      .readonly(),
    /** New drivers who join the free-agent pool as prospects each winter. */
    rookies: z
      .strictObject({
        /**
         * Prospects arrive at any age from `youngestAge` to `oldestAge`. The odds rise in a straight
         * line with age, from 1 at the youngest to `oldestAgeOdds` at the oldest.
         */
        youngestAge: z.number().int(),
        oldestAge: z.number().int(),
        oldestAgeOdds: z.number().positive(),
        /**
         * Race pace on arrival is normally distributed with this average and spread (standard
         * deviation), whatever the age. From then on prospects age like everyone else, so the
         * younger they arrive, the more they grow.
         */
        racePaceAverage: z.number().min(0).max(MAX_RATING),
        racePaceSpread: z.number().min(0),
        /** Qualifying pace is race pace plus or minus up to this much, uniformly. */
        qualifyingPaceOffset: z.number().min(0),
      })
      .refine(
        ({ youngestAge, oldestAge }) => youngestAge <= oldestAge,
        'youngestAge must not be above oldestAge',
      )
      .readonly(),
  })
  .readonly();

/** Where rookies' names come from: one nationality, how often it appears and its names. */
export const nationalitySchema = z
  .strictObject({
    /** A country by its English name, as in a driver's `nationality`. */
    nationality: z.string().trim().min(1),
    /** Relative to the other nationalities, such as how many drivers each has had. */
    weight: z.number().positive(),
    firstNames: z.array(z.string().trim().min(1)).min(1).readonly(),
    surnames: z.array(z.string().trim().min(1)).min(1).readonly(),
  })
  .readonly();

export const pointsSchema = z
  .strictObject({
    /** Points by finishing position: index 0 is the winner. Later positions score nothing. */
    race: z
      .array(z.number().int().min(0))
      .min(1)
      .refine(
        (table) => table.every((value, i) => i === 0 || value <= (table[i - 1] ?? 0)),
        'A lower position cannot score more than a higher one',
      )
      .readonly(),
  })
  .readonly();

export const worldSchema = z
  .strictObject({
    teams: z.array(teamSchema).min(1).readonly(),
    drivers: z.array(driverSchema).min(1).readonly(),
    circuits: z.array(circuitSchema).min(1).readonly(),
    /**
     * The grid line-up for the next season to be created, with each seat's contract. Active
     * drivers missing from it are free agents.
     */
    entries: z.array(seatSchema).min(1).readonly(),
    balance: balanceSchema,
    points: pointsSchema,
    /** Rookies get a nationality, weighted, and a first name and surname from it. */
    nationalities: z.array(nationalitySchema).min(1).readonly(),
  })
  .superRefine((world, ctx) => {
    const report = issueReporter(ctx);

    const uniqueIds = (key: 'teams' | 'drivers' | 'circuits') => {
      const ids = new Set(world[key].map((item) => item.id));
      if (ids.size !== world[key].length) report('Duplicate id', [key]);
      return ids;
    };
    const teamIds = uniqueIds('teams');
    const driverIds = uniqueIds('drivers');
    uniqueIds('circuits');

    const entered = new Set<string>();
    world.entries.forEach(({ driverId, teamId, contractUntil }, index) => {
      if (!driverIds.has(driverId)) report('Unknown driver', ['entries', index, 'driverId']);
      if (!teamIds.has(teamId)) report('Unknown team', ['entries', index, 'teamId']);
      if (entered.has(driverId)) report('Driver entered twice', ['entries', index, 'driverId']);
      /*
       * A retired driver keeps a seat only until the winter opens it, and only on a contract that
       * ends with their last season, as after the player retires by choice.
       */
      const retiredAfter = world.drivers.find((driver) => driver.id === driverId)?.retiredAfter;
      if (retiredAfter !== undefined && contractUntil > retiredAfter) {
        report('Retired driver entered', ['entries', index, 'driverId']);
      }
      if (world.drivers.some((driver) => driver.id === driverId && isProspect(driver))) {
        report('A prospect holds a seat without a debut year', ['entries', index, 'driverId']);
      }
      entered.add(driverId);
    });
  })
  .readonly();

export type Balance = z.infer<typeof balanceSchema>;
export type PointsSystem = z.infer<typeof pointsSchema>;
export type World = z.infer<typeof worldSchema>;
export type Nationality = z.infer<typeof nationalitySchema>;
