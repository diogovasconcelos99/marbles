/**
 * The driver market between seasons. Seats whose contract has run out open up, new prospects join
 * the free-agent pool, and AI teams fill every open seat from the pool, best car first. Each
 * signing gets a contract whose length depends on how good and how old the driver is. Drivers
 * left without a seat for too many winters in a row retire. The tuning lives under `market` and
 * `contracts` in the balance data.
 *
 * Until the player gets offers, the player's driver always stays: a contract of theirs that runs
 * out is renewed at the same team.
 */
import { ageIn, projectedOverallPace } from './ageing';
import { isActive, isProspect, overallPace, type Driver, type Seat } from './domain';
import { clamp, compareIds } from './math';
import { nextGaussian, type Rng } from './rng';
import { createProspect } from './rookies';
import type { Balance, World } from './world';

/**
 * The contract length, in seasons, a driver can expect: 1, plus up to `maxYears - 1` more the
 * closer their overall pace is to `bestPace` (squared, so only the very best get long deals),
 * times a bell over age that is 1 at `peakAge`.
 */
export function expectedContractYears(
  contracts: Balance['contracts'],
  pace: number,
  bestPace: number,
  age: number,
): number {
  const { maxYears, skillRange, peakAge, ageSpread } = contracts;
  const closeness = clamp(1 - (bestPace - pace) / skillRange, 0, 1);
  const ageBell = Math.exp(-0.5 * ((age - peakAge) / ageSpread) ** 2);
  return 1 + (maxYears - 1) * closeness ** 2 * ageBell;
}

/**
 * A whole number of seasons from `expectedYears`, offset by `standardNormal` times `lengthNoise`,
 * from 1 to `maxYears`.
 */
export function contractYears(
  contracts: Balance['contracts'],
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
  balance: Pick<Balance, 'ageing' | 'market'>,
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
  market: Balance['market'],
  rated: number,
  offset: number,
  stayingAtLastTeam: boolean,
): number {
  return rated + offset + (stayingAtLastTeam ? market.loyaltyBonus : 0);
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
  readonly rng: Rng;
}

interface Candidate {
  readonly driver: Driver;
  readonly ratedPace: number;
  readonly offset: number;
  /** The team whose seat the driver held until their contract ran out, if any. */
  readonly lastTeamId: string | undefined;
}

/** The candidate `teamId` scores highest, ties going to the lower id. */
function bestCandidate(
  market: Balance['market'],
  pool: readonly Candidate[],
  teamId: string,
): Candidate | undefined {
  const scoreOf = (candidate: Candidate) =>
    candidateScore(market, candidate.ratedPace, candidate.offset, candidate.lastTeamId === teamId);
  let best: Candidate | undefined;
  for (const candidate of pool) {
    if (!best) {
      best = candidate;
      continue;
    }
    const difference = scoreOf(candidate) - scoreOf(best);
    if (
      difference > 0 ||
      (difference === 0 && compareIds(candidate.driver.id, best.driver.id) < 0)
    ) {
      best = candidate;
    }
  }
  return best;
}

/** A signed prospect, who now debuts in `year`. */
function debutingIn(prospect: Driver, year: number): Driver {
  const { id, name, nationality, birthYear, racePace, qualifyingPace } = prospect;
  return { id, name, nationality, birthYear, debutYear: year, racePace, qualifyingPace };
}

/**
 * Runs the market for the season raced in `year`, on a world whose drivers are already aged for
 * it. `lastSeasonRaced` gives every driver's last season raced, as `lastSeasonsRaced` does.
 *
 * In order:
 * 1. Seats of retired drivers and contracts that ended before `year` open up. Their drivers join
 *    the pool, remembering the team they leave for its loyalty bonus.
 * 2. `prospectsPerYear` new prospects join the pool.
 * 3. Every candidate in the pool draws their winter offset, in world order.
 * 4. Teams in order of car rating, best first (ties by id), fill their open seats in entry
 *    order with the candidate they score highest (`candidateScore` of the `ratedPace`, ties by
 *    id), each signing drawing its contract
 *    length. A team that finds the pool empty signs a new prospect. Signed prospects debut.
 * 5. Drivers still without a seat retire if that makes `seatlessOffSeasonsToRetire` winters in a
 *    row; prospects are removed instead.
 */
export function runMarket(
  world: World,
  year: number,
  playerDriverId: string,
  lastSeasonRaced: ReadonlyMap<string, number>,
  rng: Rng,
): Market {
  const { market, contracts } = world.balance;
  const drivers = new Map(world.drivers.map((driver) => [driver.id, driver]));
  const takenIds = new Set(drivers.keys());

  /* 1. Open the seats. The player's seat is never open, only renewed. */
  const lastTeamOf = new Map<string, string>();
  const seats: (Seat | undefined)[] = world.entries.map((seat) => {
    const driver = drivers.get(seat.driverId);
    if (!driver || !isActive(driver)) return undefined;
    if (seat.contractUntil >= year) return seat;
    if (seat.driverId !== playerDriverId) lastTeamOf.set(seat.driverId, seat.teamId);
    return undefined;
  });
  const renewingPlayer = world.entries.findIndex(
    (seat) => seat.driverId === playerDriverId && seat.contractUntil < year,
  );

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
  const pool: Candidate[] = [];
  for (const driver of drivers.values()) {
    if (!isActive(driver) || seated.has(driver.id) || driver.id === playerDriverId) continue;
    const draw = nextGaussian(rng);
    rng = draw.rng;
    pool.push({
      driver,
      ratedPace: ratedPace(world.balance, driver, year),
      offset: draw.value * market.candidateNoise,
      lastTeamId: lastTeamOf.get(driver.id),
    });
  }

  /* 4. Teams fill their seats, best car first. */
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

  const carRating = new Map(world.teams.map((team) => [team.id, team.carRating]));
  const teamOrder = [...new Set(world.entries.map((seat) => seat.teamId))].sort(
    (a, b) => (carRating.get(b) ?? 0) - (carRating.get(a) ?? 0) || compareIds(a, b),
  );
  const signings: Seat[] = [];
  const rookieIds: string[] = [];
  for (const teamId of teamOrder) {
    world.entries.forEach((original, index) => {
      if (original.teamId !== teamId || seats[index]) return;

      let driver: Driver;
      if (index === renewingPlayer) {
        const player = drivers.get(playerDriverId);
        if (!player) throw new RangeError(`Unknown player driver: ${playerDriverId}`);
        driver = player;
      } else {
        const best = bestCandidate(market, pool, teamId);
        if (best) pool.splice(pool.indexOf(best), 1);
        driver = best?.driver ?? addProspect();
      }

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

  /* 5. Too long without a seat. */
  const retiredDriverIds: string[] = [];
  const removedProspectIds: string[] = [];
  for (const { driver } of pool) {
    const lastRaced = lastSeasonRaced.get(driver.id);
    const seatlessSince = lastRaced ?? (driver.prospectSince ?? year) - 1;
    if (year - seatlessSince < market.seatlessOffSeasonsToRetire) continue;
    if (lastRaced === undefined) {
      drivers.delete(driver.id);
      removedProspectIds.push(driver.id);
    } else {
      drivers.set(driver.id, { ...driver, retiredAfter: lastRaced });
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
    rng,
  };
}
