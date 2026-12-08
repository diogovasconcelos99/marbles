import { z } from 'zod';
import { seasonSchema } from './domain';
import { createRng, isUint32 } from './rng';
import { createSeason, runNextRace } from './season';
import { worldSchema, type World } from './world';

/** Bump on every breaking change to the state shape, and ship a migration with it. */
export const SCHEMA_VERSION = 3;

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
    season: seasonSchema,
  })
  .superRefine(({ playerDriverId, world, season }, ctx) => {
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

/**
 * Older shapes that can be upgraded. Version 1 had no season. A version 2 state with a season
 * records neither the player nor the data it used, so only one without a season qualifies.
 */
const upgradableSchema = z.union([
  z.strictObject({ schemaVersion: z.literal(1), ...base }),
  z.strictObject({ schemaVersion: z.literal(2), ...base, season: z.null() }),
]);

function migrate(data: unknown): unknown {
  const old = upgradableSchema.safeParse(data);
  if (!old.success) return data;
  const { seed, rng } = old.data;
  return { schemaVersion: SCHEMA_VERSION, seed, rng, career: null };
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
  return { ...state, career: { playerDriverId, world, season }, rng };
}

export function advanceRace(state: GameState): GameState {
  if (!state.career) throw new RangeError('No career has been started');
  const { career } = state;
  const { season, rng } = runNextRace(career.world, career.season, state.rng);
  return { ...state, career: { ...career, season }, rng };
}

export function serializeGameState(state: GameState): string {
  return JSON.stringify(state);
}

/** Migrates old saves. Throws on malformed JSON, an unknown version or an invalid shape. */
export function deserializeGameState(json: string): GameState {
  return gameStateSchema.parse(migrate(JSON.parse(json)));
}
