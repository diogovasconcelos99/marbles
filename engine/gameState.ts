import { z } from 'zod';
import { isActive, issueReporter, seasonSchema, type Season, type Seat } from './domain';
import { ageDrivers } from './ageing';
import { developCars } from './development';
import { retireDrivers } from './retirement';
import { bestCarOffer, runMarket, SIT_OUT, type ChooseOffer, type PlayerMarket } from './market';
import { createRng, isUint32 } from './rng';
import { createSeason, isSeasonComplete, lastSeasonsRaced, runNextRace } from './season';
import { worldSchema, type World } from './world';
import { byId } from './math';

/**
 * Stays at 1 during early development: a save with an older shape is rejected, not migrated.
 * Once saves need to survive changes, bump this on every breaking change and add a migration.
 */
export const SCHEMA_VERSION = 1;

const uint32 = z.number().refine(isUint32, 'Expected an unsigned 32-bit integer');
const base = { seed: uint32, rng: z.strictObject({ state: uint32 }) };

const careerSchema = z
  .strictObject({
    /**
     * The driver the player plays as. They follow the same market and retirement rules as every
     * other driver, so they may sit a season out as a free agent or retire, and the career goes on.
     */
    playerDriverId: z.string(),
    /**
     * Copy of the data taken when the career started, so later changes to ratings or tuning do not
     * alter it. A breaking change to the world schema is therefore a breaking change to saves.
     */
    world: worldSchema,
    /** The season being played. */
    season: seasonSchema,
    /** Completed seasons before the current one, oldest first. */
    history: z.array(seasonSchema).readonly(),
  })
  .superRefine(({ playerDriverId, world, season, history }, ctx) => {
    const report = issueReporter(ctx);

    const ids = (items: readonly { readonly id: string }[]) => new Set(items.map(({ id }) => id));
    const drivers = ids(world.drivers);
    const teams = ids(world.teams);
    const circuits = ids(world.circuits);

    if (!drivers.has(playerDriverId)) {
      report('The player is not a driver of the world', ['playerDriverId']);
    }
    if (!season.entries.every((e) => drivers.has(e.driverId) && teams.has(e.teamId))) {
      report('The season enters a driver or team missing from its world', ['season', 'entries']);
    }
    if (world.entries.some((seat) => seat.contractUntil < season.year)) {
      report('A seat of the world has a contract that ended before the season', [
        'world',
        'entries',
      ]);
    }
    if (!season.calendar.every((circuitId) => circuits.has(circuitId))) {
      report('The calendar has a circuit missing from its world', ['season', 'calendar']);
    }
    history.forEach((past, index) => {
      if (!isSeasonComplete(past)) {
        report('A past season is not complete', ['history', index]);
      }
      if (past.year !== season.year - (history.length - index)) {
        report('Past seasons must be consecutive years before the current one', [
          'history',
          index,
          'year',
        ]);
      }
    });
  })
  .readonly();

export const gameStateSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  ...base,
  /** Null until the player chooses a driver. */
  career: careerSchema.nullable(),
});

export type Career = z.infer<typeof careerSchema>;
export type GameState = Readonly<z.infer<typeof gameStateSchema>>;

/** Every season of the career, oldest first: the completed ones, then the current one. */
export function careerSeasons(career: Career): readonly Season[] {
  return [...career.history, career.season];
}

/** The year of the career's first season. */
export function careerStartYear(career: Career): number {
  return career.history[0]?.year ?? career.season.year;
}

/** The career's season raced in `year`, past or current. Undefined for any other year. */
export function careerSeason(career: Career, year: number): Season | undefined {
  return careerSeasons(career).find((season) => season.year === year);
}

export function createGameState(seed: number): GameState {
  return { schemaVersion: SCHEMA_VERSION, seed, rng: createRng(seed), career: null };
}

/** Starts a season as one of the drivers on the grid, replacing any current career. */
export function startCareer(
  world: World,
  state: GameState,
  playerDriverId: string,
  year: number,
): GameState {
  if (!world.entries.some((e) => e.driverId === playerDriverId)) {
    throw new RangeError(`Driver is not on the grid: ${playerDriverId}`);
  }
  const { season, rng } = createSeason(world, year, state.rng);
  return { ...state, career: { playerDriverId, world, season, history: [] }, rng };
}

/* The guards every career action starts with; each throws the RangeError that refuses it. */
function careerOf(state: GameState): Career {
  if (!state.career) throw new RangeError('No career has been started');
  return state.career;
}

/** Checks that the career's current season is complete, and returns the career. */
function requireCompleteSeason(state: GameState): Career {
  const career = careerOf(state);
  if (!isSeasonComplete(career.season)) throw new RangeError('The season is not complete yet');
  return career;
}

export function advanceRace(state: GameState): GameState {
  const career = careerOf(state);
  const { season, rng } = runNextRace(career.world, career.season, state.rng);
  return { ...state, career: { ...career, season }, rng };
}

/**
 * Runs every remaining race of the season. Identical to calling `advanceRace` once per race, since
 * each race draws from the same PRNG stream either way.
 */
export function advanceToSeasonEnd(state: GameState): GameState {
  if (isSeasonComplete(careerOf(state).season)) {
    throw new RangeError('The season is already complete');
  }

  let next = state;
  while (next.career && !isSeasonComplete(next.career.season)) next = advanceRace(next);
  return next;
}

/**
 * The player chooses to retire after the finished season. Their driver retires with the
 * `voluntary` reason, so they skip the winter's retirement roll, and a contract that had not run
 * out is voided: it now ends with the finished season, so the market opens the seat. The career
 * goes on without them.
 */
export function retirePlayer(state: GameState): GameState {
  const career = requireCompleteSeason(state);
  const player = byId(career.world.drivers, career.playerDriverId);
  if (!player || !isActive(player)) throw new RangeError('The player has already retired');

  const drivers = career.world.drivers.map((driver) =>
    driver === player
      ? { ...driver, retiredAfter: career.season.year, retirementReason: 'voluntary' as const }
      : driver,
  );
  const lastYear = career.season.year;
  const entries = career.world.entries.map((seat) =>
    seat.driverId === player.id ? { ...seat, contractUntil: lastYear } : seat,
  );
  return { ...state, career: { ...career, world: { ...career.world, drivers, entries } } };
}

/** What happened in one winter, for reports and, later, the winter screen. */
export interface OffSeason {
  /** The season the winter leads into. */
  readonly year: number;
  /** Drivers who retired after the finished season, on the grid or off it, in roll order. */
  readonly retiredDriverIds: readonly string[];
  /** Drivers who retired after going too many winters without a seat. */
  readonly seatlessRetiredDriverIds: readonly string[];
  /** Prospects removed after going too many winters unsigned without ever racing. */
  readonly removedProspectIds: readonly string[];
  /** Every contract signed, in signing order, renewals included. */
  readonly signings: readonly Seat[];
  /** Drivers who debut in the new season. */
  readonly rookieIds: readonly string[];
  /** Active drivers without a seat for the new season, in world order. */
  readonly freeAgentIds: readonly string[];
  /**
   * The player's offers, when they were on the market: their contract had run out or they had no
   * seat. Undefined otherwise.
   */
  readonly playerMarket: PlayerMarket | undefined;
}

/**
 * Files the finished season under history and runs the winter: every car develops, drivers on
 * the grid or off it may retire, the others age, the driver market fills the grid for the new
 * season, and the new season starts with a fresh form roll. Also reports what the winter did.
 *
 * If the player is on the market, `choose` picks what they do with their offers. The default,
 * for simulations, signs the offer from the best car.
 */
export function runOffSeason(
  state: GameState,
  choose: ChooseOffer = bestCarOffer,
): { state: GameState; offSeason: OffSeason } {
  const career = requireCompleteSeason(state);

  const year = career.season.year + 1;
  const lastSeasonRaced = lastSeasonsRaced(careerSeasons(career));
  const developed = developCars(career.world, year, state.rng);
  const retirements = retireDrivers(developed.world, career.season, developed.rng);
  const agedWorld = ageDrivers(retirements.world, year);
  const marketHistory = { lastSeasonRaced, careerStartYear: careerStartYear(career) };
  const market = runMarket(agedWorld, year, marketHistory, retirements.rng, {
    driverId: career.playerDriverId,
    choose,
  });
  const { season, rng } = createSeason(market.world, year, market.rng);
  return {
    state: {
      ...state,
      career: {
        ...career,
        world: market.world,
        season,
        history: [...career.history, career.season],
      },
      rng,
    },
    offSeason: {
      year,
      retiredDriverIds: retirements.retiredDriverIds,
      seatlessRetiredDriverIds: market.retiredDriverIds,
      removedProspectIds: market.removedProspectIds,
      signings: market.signings,
      rookieIds: market.rookieIds,
      freeAgentIds: market.freeAgentIds,
      playerMarket: market.playerMarket,
    },
  };
}

/** `runOffSeason` without its report. */
export function startNextSeason(state: GameState, choose: ChooseOffer = bestCarOffer): GameState {
  return runOffSeason(state, choose).state;
}

/**
 * The player's offers in the coming winter, and whether it is their last chance to find a seat,
 * or undefined when they are not on the market. The winter is fully seeded and the offers come
 * before the player's choice, so `runOffSeason` on the same state makes exactly these offers
 * whatever is chosen. Nothing is saved: the finished season is the state to come back to.
 */
export function upcomingPlayerMarket(state: GameState): PlayerMarket | undefined {
  return runOffSeason(state, () => SIT_OUT).offSeason.playerMarket;
}

/**
 * Completes the next `count` seasons, rolling over between them: from mid-season the current
 * season counts as the first, and from a finished season the next one does. Ends on a finished
 * season. Meant for debugging and balancing.
 */
export function simulateSeasons(state: GameState, count: number): GameState {
  careerOf(state); // Refuses without a career.
  if (!Number.isInteger(count) || count < 1) throw new RangeError('Expected a positive count');

  let next = state;
  for (let i = 0; i < count; i++) {
    if (next.career && isSeasonComplete(next.career.season)) next = startNextSeason(next);
    next = advanceToSeasonEnd(next);
  }
  return next;
}

export function serializeGameState(state: GameState): string {
  return JSON.stringify(state);
}

/**
 * Longest save text that is read, in characters. A season adds about 55,000, so this allows careers
 * of roughly 900 seasons. Anything longer is refused before parsing, so a huge save fails at once
 * instead of freezing the page while it parses.
 */
export const MAX_SAVE_LENGTH = 50_000_000;

/** Throws on a save that is too long, malformed JSON, another schema version or an invalid shape. */
export function deserializeGameState(json: string): GameState {
  if (json.length > MAX_SAVE_LENGTH) {
    throw new RangeError(`The save is longer than ${MAX_SAVE_LENGTH} characters`);
  }
  return gameStateSchema.parse(JSON.parse(json));
}
