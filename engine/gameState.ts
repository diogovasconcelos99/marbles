import { z } from 'zod';
import { createRng, isUint32 } from './rng';

/** Bump on every breaking change to the state shape, and ship a migration with it. */
export const SCHEMA_VERSION = 1;

const uint32 = z.number().refine(isUint32, 'Expected an unsigned 32-bit integer');

export const gameStateSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  seed: uint32,
  rng: z.strictObject({ state: uint32 }),
});

export type GameState = Readonly<z.infer<typeof gameStateSchema>>;

export function createGameState(seed: number): GameState {
  return { schemaVersion: SCHEMA_VERSION, seed, rng: createRng(seed) };
}

export function serializeGameState(state: GameState): string {
  return JSON.stringify(state);
}

/** Throws on malformed JSON, an unknown schema version or an invalid shape. */
export function deserializeGameState(json: string): GameState {
  return gameStateSchema.parse(JSON.parse(json));
}
