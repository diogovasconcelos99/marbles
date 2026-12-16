/**
 * The driver market between seasons. Seats whose contract has run out open up, new prospects join
 * the free-agent pool, and AI teams fill every open seat from the pool, best car first. Each
 * signing gets a contract whose length depends on how good and how old the driver is. Drivers
 * left without a seat for too many winters in a row retire. The tuning lives under `market` and
 * `contracts` in the balance data.
 *
 * The player's driver follows the same rules, but signs only by choice: when they are in the pool,
 * every team that wants them makes an offer, and the player signs one or sits the season out.
 */
import {
  ageIn,
  createProspect,
  isActive,
  isProspect,
  overallPace,
  projectedOverallPace,
  type AgeingBalance,
  type Driver,
} from '../driver';
import {
  byId,
  clamp,
  compareIds,
  nextGaussian,
  portableExp,
  rankAmong,
  square,
  type Rng,
} from '../shared';
import type { World } from '../world';
import type { ContractBalance, MarketBalance } from './balance';
import { type Seat } from './schema';

/**
 * The contract length, in seasons, a driver can expect: 1, plus up to `maxYears - 1` more the
 * closer their overall pace is to `bestPace` (squared, so only the very best get long deals),
 * times a bell over age that is 1 at `peakAge`.
 */
export function expectedContractYears(
  contracts: ContractBalance,
  pace: number,
  bestPace: number,
  age: number,
): number {
  const { maxYears, skillRange, peakAge, ageSpread } = contracts;
  const closeness = clamp(1 - (bestPace - pace) / skillRange, 0, 1);
  const ageBell = portableExp(-0.5 * square((age - peakAge) / ageSpread));
  return 1 + (maxYears - 1) * square(closeness) * ageBell;
}

/**
 * A whole number of seasons from `expectedYears`, offset by `standardNormal` times `lengthNoise`,
 * from 1 to `maxYears`.
 */
export function contractYears(
  contracts: ContractBalance,
  expectedYears: number,
  standardNormal: number,
): number {
  const years = Math.round(expectedYears + standardNormal * contracts.lengthNoise);
  return clamp(years, 1, contracts.maxYears);
}

/**
 * The overall pace a team rates a candidate at: the pace they are projected to reach
 * `projectionSeasons` ahead along the ageing curve while they are still improving, so young
 * drivers' potential counts, and their pace now otherwise, so veterans are not marked down for
 * the decline still ahead of them.
 */
export function ratedPace(
  balance: { readonly ageing: AgeingBalance; readonly market: MarketBalance },
  driver: Pick<Driver, 'birthYear' | 'racePace' | 'qualifyingPace'>,
  year: number,
): number {
  const projected = projectedOverallPace(
    balance.ageing,
    driver,
    year,
    balance.market.projectionSeasons,
  );
  return Math.max(overallPace(driver), projected);
}

/** A team's score for a candidate: rated pace, the winter's offset and any loyalty. */
export function candidateScore(
  market: MarketBalance,
  rated: number,
  offset: number,
  stayingAtLastTeam: boolean,
): number {
  return rated + offset + (stayingAtLastTeam ? market.loyaltyBonus : 0);
}

/**
 * How many winters in a row a driver without a seat may still go unsigned, counting the one before
 * the season raced in `year`. If no team signs them in the last of these, they retire, or leave
 * the world as a prospect who never raced. `lastRaced` is the driver's last season raced in the
 * career, if any.
 */
export function seatlessWintersLeft(
  market: Pick<MarketBalance, 'seatlessOffSeasonsToRetire'>,
  driver: Pick<Driver, 'prospectSince' | 'debutYear'>,
  lastRaced: number | undefined,
  year: number,
  /** The first season of the career, as `careerStartYear` gives it. */
  careerStartYear: number,
): number {
  return (
    market.seatlessOffSeasonsToRetire -
    (year - 1 - seatlessSince(driver, lastRaced, careerStartYear, year))
  );
}

/**
 * The last season a driver had a seat. A prospect has been seatless since the season before they
 * joined the pool. A driver who debuted before the career but has not raced in it was already
 * without a seat when it began.
 */
function seatlessSince(
  driver: Pick<Driver, 'prospectSince' | 'debutYear'>,
  lastRaced: number | undefined,
  careerStartYear: number,
  year: number,
): number {
  if (lastRaced !== undefined) return lastRaced;
  if (isProspect(driver)) return (driver.prospectSince ?? year) - 1;
  return careerStartYear - 1;
}

/** What the market needs to know about the seasons raced before it. */
export interface MarketHistory {
  /** Every driver's last season raced in the career, as `lastSeasonsRaced` gives it. */
  readonly lastSeasonRaced: ReadonlyMap<string, number>;
  /** The first season of the career, as `careerStartYear` gives it. */
  readonly careerStartYear: number;
}

/** A team's offer to the player: a seat for the new season, with its contract. */
export interface ContractOffer {
  readonly teamId: string;
  /** The last season of the contract, as on a `Seat`. Drawn like any AI signing's length. */
  readonly contractUntil: number;
  /** The team's car rating for the new season, after the winter's development. */
  readonly carRating: number;
  /** Where that car ranks among the new season's cars: 1 for the best. Ties share a rank. */
  readonly carRank: number;
  /** The chance one of the team's cars finishes a race in the new season. */
  readonly reliability: number;
  /**
   * The drivers whose contracts with the team run on into the new season, in entry order: the
   * player's teammates for sure. Empty when the team's other seats are open as well.
   */
  readonly teammateIds: readonly string[];
}

/** The player's winter on the market. */
export interface PlayerMarket {
  /** Every offer they got, best car first. Possibly none. */
  readonly offers: readonly ContractOffer[];
  /**
   * True when this is their last winter to find a seat: unless they sign, they retire after
   * going `seatlessOffSeasonsToRetire` winters in a row without one.
   */
  readonly lastChance: boolean;
}

/** What the player does with their offers: sign one of them, or sit the season out. */
export type PlayerChoice =
  { readonly kind: 'sign'; readonly teamId: string } | { readonly kind: 'sit-out' };

export const SIT_OUT: PlayerChoice = { kind: 'sit-out' };

/** Picks what the player does with the offers they got, possibly none. */
export type ChooseOffer = (offers: readonly ContractOffer[]) => PlayerChoice;

/**
 * The choice a simulation makes for the player: the offer from the best car (ties by team id),
 * or sitting out without any offer.
 */
export const bestCarOffer: ChooseOffer = (offers) => {
  const [best] = [...offers].sort(
    (a, b) => b.carRating - a.carRating || compareIds(a.teamId, b.teamId),
  );
  return best ? { kind: 'sign', teamId: best.teamId } : SIT_OUT;
};

/** The player's part in the market: who they are and how they choose. */
export interface PlayerInMarket {
  readonly driverId: string;
  readonly choose: ChooseOffer;
}

export interface Market {
  /** The world with the new grid, the prospects and the retirements. */
  readonly world: World;
  /** Every new contract, in the order it was signed. */
  readonly signings: readonly Seat[];
  /** Drivers who debut in the new season. */
  readonly rookieIds: readonly string[];
  /** Drivers who retired after going too many winters without a seat. */
  readonly retiredDriverIds: readonly string[];
  /** Prospects removed after going too many winters unsigned without ever racing. */
  readonly removedProspectIds: readonly string[];
  /** Active drivers left without a seat, in world order. */
  readonly freeAgentIds: readonly string[];
  /**
   * The player's offers, when they were in the pool: their contract had run out or they had no
   * seat. Undefined when their seat ran on, they retired or there is no player.
   */
  readonly playerMarket: PlayerMarket | undefined;
  readonly rng: Rng;
}

interface Candidate {
  readonly driver: Driver;
  readonly ratedPace: number;
  readonly offset: number;
  /** The team whose seat the driver held until their contract ran out, if any. */
  readonly lastTeamId: string | undefined;
  /**
   * `lastTeamId` when that team wants to keep the driver: they rank among its best candidates
   * for its open seats. The driver then only leaves for a team whose car is more than
   * `switchMargin` better.
   */
  readonly keptBy: string | undefined;
}

/** The pool as `teamId` ranks it: highest score first, ties going to the lower id. */
function rankedFor(market: MarketBalance, pool: readonly Candidate[], teamId: string): Candidate[] {
  const scoreOf = (candidate: Candidate) =>
    candidateScore(market, candidate.ratedPace, candidate.offset, candidate.lastTeamId === teamId);
  return [...pool].sort((a, b) => scoreOf(b) - scoreOf(a) || compareIds(a.driver.id, b.driver.id));
}

/** A signed prospect, who now debuts in `year`, keeping the season they joined the pool for. */
function debutingIn(prospect: Driver, year: number): Driver {
  return { ...prospect, debutYear: year };
}

/**
 * Runs the market for the season raced in `year`, on a world whose drivers are already aged for
 * it, given what `history` says about the seasons before it.
 *
 * In order:
 * 1. Seats of retired drivers and contracts that ended before `year` open up. Their drivers join
 *    the pool, remembering the team they leave for its loyalty bonus.
 * 2. `prospectsPerYear` new prospects join the pool.
 * 3. Every candidate in the pool draws their winter offset, in world order. Each team then
 *    marks the drivers whose contract just ended there that it wants to keep: those among its
 *    top-ranked candidates, as many as it has seats open.
 * 4. If the player is in the pool, every team that could still sign them when its turn comes in
 *    step 5 offers them a seat, best car first, each offer drawing its contract length: a team
 *    offers if it ranks the player among its top candidates, as many as the seats open at it and
 *    at every team picking before it. So the player gets an offer whenever an AI driver of their
 *    level could be signed. The player either signs one, taking that team's first open seat, or sits out and
 *    cannot be signed this winter. Without offers, they sit out.
 * 5. Teams in order of car rating, best first (ties by id), fill their open seats in entry
 *    order with the candidate they score highest (`candidateScore` of the `ratedPace`, ties by
 *    id) who may join them: a driver their last team wants to keep only joins a team whose car
 *    rating is more than `switchMargin` higher, each signing drawing its contract
 *    length. A team that finds the pool empty signs a new prospect. Signed prospects debut.
 * 6. Drivers still without a seat retire if that makes `seatlessOffSeasonsToRetire` winters in a
 *    row, counted for a driver who debuted before the career and never raced in it from its start;
 *    prospects are removed instead.
 */
export function runMarket(
  world: World,
  year: number,
  history: MarketHistory,
  rng: Rng,
  player?: PlayerInMarket,
): Market {
  const { lastSeasonRaced, careerStartYear } = history;
  const { market, contracts } = world.balance;
  const carRating = new Map(world.teams.map((team) => [team.id, team.carRating]));
  const drivers = new Map(world.drivers.map((driver) => [driver.id, driver]));
  const takenIds = new Set(drivers.keys());

  /* 1. Open the seats. */
  const lastTeamOf = new Map<string, string>();
  const seats: (Seat | undefined)[] = world.entries.map((seat) => {
    const driver = drivers.get(seat.driverId);
    if (!driver || !isActive(driver)) return undefined;
    if (seat.contractUntil >= year) return seat;
    lastTeamOf.set(seat.driverId, seat.teamId);
    return undefined;
  });

  /* 2. New prospects. */
  const addProspect = () => {
    const created = createProspect(world, year, takenIds, rng);
    rng = created.rng;
    takenIds.add(created.driver.id);
    drivers.set(created.driver.id, created.driver);
    return created.driver;
  };
  for (let i = 0; i < market.prospectsPerYear; i++) addProspect();

  /* 3. The pool, with each candidate's offset for this winter. */
  const seated = new Set(seats.flatMap((seat) => (seat ? [seat.driverId] : [])));
  const unranked: Candidate[] = [];
  for (const driver of drivers.values()) {
    if (!isActive(driver) || seated.has(driver.id)) continue;
    const draw = nextGaussian(rng);
    rng = draw.rng;
    unranked.push({
      driver,
      ratedPace: ratedPace(world.balance, driver, year),
      offset: draw.value * market.candidateNoise,
      lastTeamId: lastTeamOf.get(driver.id),
      keptBy: undefined,
    });
  }

  /*
   * Each team wants to keep the drivers whose contract just ended there if they rank among its
   * best candidates for the seats it has open.
   */
  const openSeatsOf = (teamId: string) =>
    world.entries.filter((seat, index) => seat.teamId === teamId && !seats[index]).length;
  const kept = new Map<string, string>();
  for (const teamId of new Set(lastTeamOf.values())) {
    const wanted = rankedFor(market, unranked, teamId).slice(0, openSeatsOf(teamId));
    for (const { driver, lastTeamId } of wanted) {
      if (lastTeamId === teamId) kept.set(driver.id, teamId);
    }
  }
  const pool = unranked.map((candidate) => ({
    ...candidate,
    keptBy: kept.get(candidate.driver.id),
  }));

  const bestPace = Math.max(
    ...[...drivers.values()].filter(isActive).map((driver) => overallPace(driver)),
  );
  const sign = (driver: Driver, teamId: string): Seat => {
    const draw = nextGaussian(rng);
    rng = draw.rng;
    const expected = expectedContractYears(
      contracts,
      overallPace(driver),
      bestPace,
      ageIn(driver, year),
    );
    const years = contractYears(contracts, expected, draw.value);
    return { driverId: driver.id, teamId, contractUntil: year + years - 1 };
  };
  const teamOrder = [...new Set(world.entries.map((seat) => seat.teamId))].sort(
    (a, b) => (carRating.get(b) ?? 0) - (carRating.get(a) ?? 0) || compareIds(a, b),
  );
  const signings: Seat[] = [];
  /* A driver left without a seat this winter retires, or leaves the world as a prospect. */
  const isLastSeatlessWinter = (driver: Driver) =>
    seatlessWintersLeft(market, driver, lastSeasonRaced.get(driver.id), year, careerStartYear) <= 1;

  /*
   * 4. The player's offers. The teams picking earlier may take that many better candidates
   * first, so a team ranking the player lower than its own open seats can still end up wanting them.
   */
  const playerCandidate = player && pool.find(({ driver }) => driver.id === player.driverId);
  let playerMarket: PlayerMarket | undefined;
  let sittingOutId: string | undefined;
  if (playerCandidate) {
    let seatsSoFar = 0;
    const offerSeats = teamOrder.flatMap((teamId) => {
      const open = openSeatsOf(teamId);
      if (open === 0) return [];
      seatsSoFar += open;
      const wanted = rankedFor(market, pool, teamId).slice(0, seatsSoFar);
      return wanted.includes(playerCandidate) ? [sign(playerCandidate.driver, teamId)] : [];
    });
    const offers = offerSeats.map(({ teamId, contractUntil }): ContractOffer => {
      const team = byId(world.teams, teamId);
      if (!team) throw new RangeError(`Unknown team ${teamId}`);
      return {
        teamId,
        contractUntil,
        carRating: team.carRating,
        carRank: rankAmong(team.carRating, carRating.values()),
        reliability: team.reliability,
        teammateIds: seats.flatMap((seat) => (seat?.teamId === teamId ? [seat.driverId] : [])),
      };
    });

    playerMarket = { offers, lastChance: isLastSeatlessWinter(playerCandidate.driver) };

    const choice = player.choose(offers);
    if (choice.kind === 'sign') {
      const seat = offerSeats.find(({ teamId }) => teamId === choice.teamId);
      if (!seat) throw new RangeError(`No offer from team: ${choice.teamId}`);
      const index = world.entries.findIndex(
        (original, index) => original.teamId === seat.teamId && !seats[index],
      );
      seats[index] = seat;
      signings.push(seat);
      pool.splice(pool.indexOf(playerCandidate), 1);
    } else {
      sittingOutId = playerCandidate.driver.id;
    }
  }

  /*
   * A driver their team wants to keep only leaves for a clearly better car. A player sitting out
   * joins nobody.
   */
  const mayJoin = (candidate: Candidate, teamId: string) =>
    candidate.driver.id !== sittingOutId &&
    (candidate.keptBy === undefined ||
      candidate.keptBy === teamId ||
      (carRating.get(teamId) ?? 0) > (carRating.get(candidate.keptBy) ?? 0) + market.switchMargin);

  /* 5. Teams fill their seats, best car first. */
  const rookieIds: string[] = [];
  for (const teamId of teamOrder) {
    world.entries.forEach((original, index) => {
      if (original.teamId !== teamId || seats[index]) return;

      const best = rankedFor(market, pool, teamId).find((c) => mayJoin(c, teamId));
      if (best) pool.splice(pool.indexOf(best), 1);
      let driver = best?.driver ?? addProspect();

      if (isProspect(driver)) {
        driver = debutingIn(driver, year);
        drivers.set(driver.id, driver);
        rookieIds.push(driver.id);
      }
      const seat = sign(driver, teamId);
      seats[index] = seat;
      signings.push(seat);
    });
  }

  /* 6. Too long without a seat. */
  const retiredDriverIds: string[] = [];
  const removedProspectIds: string[] = [];
  for (const { driver } of pool) {
    if (!isLastSeatlessWinter(driver)) continue;
    if (isProspect(driver)) {
      drivers.delete(driver.id);
      removedProspectIds.push(driver.id);
    } else {
      /* They sat out every season since they last raced, up to the one just finished. */
      drivers.set(driver.id, { ...driver, retiredAfter: year - 1, retirementReason: 'seatless' });
      retiredDriverIds.push(driver.id);
    }
  }

  const leaving = new Set([...retiredDriverIds, ...removedProspectIds]);
  return {
    world: {
      ...world,
      drivers: [...drivers.values()],
      entries: seats.map((seat) => {
        if (!seat) throw new RangeError('A seat was left empty');
        return seat;
      }),
    },
    signings,
    rookieIds,
    retiredDriverIds,
    removedProspectIds,
    freeAgentIds: pool.flatMap(({ driver }) => (leaving.has(driver.id) ? [] : [driver.id])),
    playerMarket,
    rng,
  };
}
