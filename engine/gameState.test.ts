import { describe, expect, it } from 'vitest';
import {
  advanceRace,
  createGameState,
  deserializeGameState,
  serializeGameState,
  SCHEMA_VERSION,
  startCareer,
  type GameState,
} from './gameState';
import { nextFloat } from './rng';
import { createSeason } from './season';
import { loadSeedWorld } from './seed';

const world = loadSeedWorld();
const start = (seed: number) => startCareer(world, createGameState(seed), 'max-verstappen', 2026);
const reload = (data: unknown) => deserializeGameState(JSON.stringify(data));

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
    expect(() => reload({ ...createGameState(1), ...override })).toThrow();
  });

  it('resumes a season mid-way exactly as if it had never been saved', () => {
    const midSeason = advanceRace(start(7));

    const restored = deserializeGameState(serializeGameState(midSeason));

    expect(advanceRace(restored)).toEqual(advanceRace(midSeason));
  });

  it('rejects malformed JSON', () => {
    expect(() => deserializeGameState('{')).toThrow(SyntaxError);
  });
});

describe('career', () => {
  it('records the chosen driver and a season that has not been raced', () => {
    const { career } = start(1);

    expect(career?.playerDriverId).toBe('max-verstappen');
    expect(career?.season.results).toEqual([]);
  });

  it('draws the same season whoever the player is', () => {
    const other = startCareer(world, createGameState(1), 'george-russell', 2026);

    expect(other.career?.season).toEqual(start(1).career?.season);
  });

  it('rejects a driver who is not on the grid', () => {
    expect(() => startCareer(world, createGameState(1), 'nobody', 2026)).toThrow(RangeError);
  });

  it('keeps the data it started with, in the save too', () => {
    const changed = { ...world, balance: { ...world.balance, raceNoise: 99 } };
    const state = startCareer(changed, createGameState(1), 'max-verstappen', 2026);

    expect(deserializeGameState(serializeGameState(state)).career?.world).toEqual(changed);
  });

  it('cannot advance before it starts', () => {
    expect(() => advanceRace(createGameState(1))).toThrow(RangeError);
  });

  const corrupt = (change: (career: NonNullable<GameState['career']>) => object) => {
    const state = start(1);
    if (!state.career) throw new Error('Expected a career');
    return { ...state, career: { ...state.career, ...change(state.career) } };
  };

  it.each([
    [
      'a player outside the season',
      corrupt(() => ({ playerDriverId: 'nobody' })),
      'The player is not entered in the season',
    ],
    [
      'an entrant missing from the world',
      // The first driver and their entry go together, so the world itself stays valid.
      corrupt(({ world: w }) => ({
        world: { ...w, drivers: w.drivers.slice(1), entries: w.entries.slice(1) },
      })),
      'driver or team missing from its world',
    ],
    [
      'a circuit missing from the world',
      corrupt(({ world: w }) => ({ world: { ...w, circuits: w.circuits.slice(1) } })),
      'circuit missing from its world',
    ],
  ])('rejects a save with %s', (_label, data, message) => {
    expect(() => reload(data)).toThrow(message);
  });
});

describe('migrations', () => {
  const rng = { state: 5 };

  it.each([
    ['version 1', { schemaVersion: 1, seed: 5, rng }],
    ['version 2 without a season', { schemaVersion: 2, seed: 5, rng, season: null }],
  ])('upgrades a %s save', (_label, old) => {
    expect(reload(old)).toEqual(createGameState(5));
  });

  it('rejects a version 2 save with a season, which records no player', () => {
    const { season } = createSeason(world, 2026, rng);

    expect(() => reload({ schemaVersion: 2, seed: 5, rng, season })).toThrow();
  });

  const asV3 = (state: GameState) => {
    if (!state.career) throw new Error('Expected a career');
    const { world } = state.career;
    return {
      ...state,
      schemaVersion: 3,
      career: {
        ...state.career,
        world: { ...world, circuits: world.circuits.map(({ id, name }) => ({ id, name })) },
      },
    };
  };

  it('upgrades a version 3 career by adding circuit countries, keeping saved names', () => {
    const current = advanceRace(start(9));
    const old = asV3(current);
    old.career.world.circuits[0] = { id: 'albert-park', name: 'Albert Park' };

    const upgraded = reload(old);

    expect(upgraded.career?.world.circuits[0]).toEqual({
      id: 'albert-park',
      name: 'Albert Park',
      country: 'Australia',
    });
    expect(upgraded.career?.world.circuits.slice(1)).toEqual(
      current.career?.world.circuits.slice(1),
    );
    expect(upgraded.career?.season).toEqual(current.career?.season);
  });

  it('upgrades a version 3 state without a career', () => {
    expect(reload({ ...createGameState(5), schemaVersion: 3 })).toEqual(createGameState(5));
  });

  it('rejects a version 3 career with a circuit it cannot place', () => {
    const old = asV3(start(9));
    old.career.world.circuits[0] = { id: 'nowhere', name: 'Nowhere' };

    expect(() => reload(old)).toThrow();
  });
});
