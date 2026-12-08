import { describe, expect, it } from 'vitest';
import {
  createGameState,
  deserializeGameState,
  serializeGameState,
  SCHEMA_VERSION,
} from './gameState';
import { nextFloat } from './rng';

describe('GameState', () => {
  it('survives a round trip, including the PRNG position', () => {
    const initial = createGameState(2026);
    const advanced = { ...initial, rng: nextFloat(initial.rng).rng };

    const restored = deserializeGameState(serializeGameState(advanced));

    expect(restored).toEqual(advanced);
    expect(nextFloat(restored.rng)).toEqual(nextFloat(advanced.rng));
  });

  it.each([
    ['an unknown schema version', { schemaVersion: SCHEMA_VERSION + 1 }],
    ['an invalid seed', { seed: -1 }],
    ['an unexpected field', { extra: true }],
  ])('rejects %s', (_label, override) => {
    const json = JSON.stringify({ ...createGameState(1), ...override });
    expect(() => deserializeGameState(json)).toThrow();
  });

  it('rejects malformed JSON', () => {
    expect(() => deserializeGameState('{')).toThrow(SyntaxError);
  });
});
