import { z } from 'zod';
import { seasonSchema } from './domain';
import { createRng, isUint32 } from './rng';
import { createSeason, runNextRace } from './season';
import type { World } from './world';

/** Bump on every breaking change to the state shape, and ship a migration with it. */
export const SCHEMA_VERSION = 2;

const uint32 = z.number().refine(isUint32, 'Expected an unsigned 32-bit integer');
const base = { seed: uint32, rng: z.strictObject({ state: uint32 }) };

export const gameStateSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  ...base,
  /** The season being played, or null before the first one starts. */
  season: seasonSchema.nullable(),
});

export type GameState = Readonly<z.infer<typeof gameStateSchema>>;

/** Version 1 had no season. */
const gameStateV1Schema = z.strictObject({ schemaVersion: z.literal(1), ...base });

function migrate(data: unknown): unknown {
  const v1 = gameStateV1Schema.safeParse(data);
  return v1.success ? { ...v1.data, schemaVersion: 2, season: null } : data;
}

export function createGameState(seed: number): GameState {
  return { schemaVersion: SCHEMA_VERSION, seed, rng: createRng(seed), season: null };
}

export function startSeason(world: World, state: GameState, year: number): GameState {
  const { season, rng } = createSeason(world, year, state.rng);
  return { ...state, season, rng };
}

export function advanceRace(world: World, state: GameState): GameState {
  if (!state.season) throw new RangeError('No season has been started');
  const { season, rng } = runNextRace(world, state.season, state.rng);
  return { ...state, season, rng };
}

export function serializeGameState(state: GameState): string {
  return JSON.stringify(state);
}

/** Migrates old saves. Throws on malformed JSON, an unknown version or an invalid shape. */
export function deserializeGameState(json: string): GameState {
  return gameStateSchema.parse(migrate(JSON.parse(json)));
}
