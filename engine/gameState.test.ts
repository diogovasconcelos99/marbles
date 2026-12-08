import { describe, expect, it } from 'vitest';
import {
  advanceRace,
  createGameState,
  deserializeGameState,
  serializeGameState,
  SCHEMA_VERSION,
  startSeason,
} from './gameState';
import { nextFloat } from './rng';
import { loadSeedWorld } from './seed';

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

  it('resumes a season mid-way exactly as if it had never been saved', () => {
    const world = loadSeedWorld();
    const midSeason = advanceRace(world, startSeason(world, createGameState(7), 2026));

    const restored = deserializeGameState(serializeGameState(midSeason));

    expect(advanceRace(world, restored)).toEqual(advanceRace(world, midSeason));
  });

  it('migrates a version 1 save', () => {
    const v1 = { schemaVersion: 1, seed: 5, rng: { state: 5 } };
    expect(deserializeGameState(JSON.stringify(v1))).toEqual(createGameState(5));
  });

  it('cannot advance before a season starts', () => {
    expect(() => advanceRace(loadSeedWorld(), createGameState(1))).toThrow(RangeError);
  });

  it('rejects malformed JSON', () => {
    expect(() => deserializeGameState('{')).toThrow(SyntaxError);
  });
});
