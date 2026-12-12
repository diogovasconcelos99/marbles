import { z } from 'zod';
import { seasonSchema, type Season } from './domain';
import { ageDrivers } from './ageing';
import { developCars } from './development';
import { retireDrivers } from './retirement';
import { signRookies } from './rookies';
import { createRng, isUint32 } from './rng';
import { createSeason, isSeasonComplete, runNextRace } from './season';
import { worldSchema, type World } from './world';

/**
 * Stays at 1 during early development: a save with an older shape is rejected, not migrated.
 * Once saves need to survive changes, bump this on every breaking change and add a migration.
 */
export const SCHEMA_VERSION = 1;

const uint32 = z.number().refine(isUint32, 'Expected an unsigned 32-bit integer');
const base = { seed: uint32, rng: z.strictObject({ state: uint32 }) };

const careerSchema = z
  .strictObject({
    /** The driver the player races as. */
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
    const report = (message: string, path: PropertyKey[]) =>
      ctx.addIssue({ code: 'custom', message, path });

    const ids = (items: readonly { readonly id: string }[]) => new Set(items.map(({ id }) => id));
    const drivers = ids(world.drivers);
    const teams = ids(world.teams);
    const circuits = ids(world.circuits);

    if (!season.entries.some((e) => e.driverId === playerDriverId)) {
      report('The player is not entered in the season', ['playerDriverId']);
    }
    if (!season.entries.every((e) => drivers.has(e.driverId) && teams.has(e.teamId))) {
      report('The season enters a driver or team missing from its world', ['season', 'entries']);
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

export function advanceRace(state: GameState): GameState {
  if (!state.career) throw new RangeError('No career has been started');
  const { career } = state;
  const { season, rng } = runNextRace(career.world, career.season, state.rng);
  return { ...state, career: { ...career, season }, rng };
}

/**
 * Runs every remaining race of the season. Identical to calling `advanceRace` once per race, since
 * each race draws from the same PRNG stream either way.
 */
export function advanceToSeasonEnd(state: GameState): GameState {
  if (!state.career) throw new RangeError('No career has been started');
  if (isSeasonComplete(state.career.season)) throw new RangeError('The season is already complete');

  let next = state;
  while (next.career && !isSeasonComplete(next.career.season)) next = advanceRace(next);
  return next;
}

/**
 * Files the finished season under history and runs the winter: every car develops, AI drivers
 * may retire, the others age, a rookie takes each seat left open, and the new season starts with
 * a fresh form roll. The market will also change the career's world here, between seasons.
 */
export function startNextSeason(state: GameState): GameState {
  if (!state.career) throw new RangeError('No career has been started');
  const { career } = state;
  if (!isSeasonComplete(career.season)) throw new RangeError('The season is not complete yet');

  const year = career.season.year + 1;
  const developed = developCars(career.world, year, state.rng);
  const retirements = retireDrivers(
    developed.world,
    career.season,
    career.playerDriverId,
    developed.rng,
  );
  const agedWorld = ageDrivers(retirements.world, year);
  const signings = signRookies(agedWorld, retirements.retiredDriverIds, year, retirements.rng);
  const { season, rng } = createSeason(signings.world, year, signings.rng);
  return {
    ...state,
    career: {
      ...career,
      world: signings.world,
      season,
      history: [...career.history, career.season],
    },
    rng,
  };
}

/**
 * Completes the next `count` seasons, rolling over between them: from mid-season the current
 * season counts as the first, and from a finished season the next one does. Ends on a finished
 * season. Meant for debugging and balancing.
 */
export function simulateSeasons(state: GameState, count: number): GameState {
  if (!state.career) throw new RangeError('No career has been started');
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

/** Throws on malformed JSON, another schema version or an invalid shape. */
export function deserializeGameState(json: string): GameState {
  return gameStateSchema.parse(JSON.parse(json));
}
